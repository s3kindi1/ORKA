"use client";

import Link from "next/link";
import { useQuery, useQueries } from "@tanstack/react-query";
import {
  Megaphone, CheckCircle2, Clock, Users, Wallet, TrendingUp, ChevronRight,
  Boxes, Lock, Globe, ArrowRight, type LucideIcon,
} from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  listCampaigns, listSpaces, getBudgetOverview, listSpaceMembers,
  type Campaign, type Space,
} from "@/lib/api";

// ── Shared styles & helpers ───────────────────────────────────────────

type Accent = "blue" | "emerald" | "amber" | "sky";
const ACCENT: Record<Accent, { chip: string; text: string; stroke: string }> = {
  blue:    { chip: "bg-blue-50 text-blue-600",       text: "text-blue-600",    stroke: "#2563eb" },
  emerald: { chip: "bg-emerald-50 text-emerald-600", text: "text-emerald-600", stroke: "#059669" },
  amber:   { chip: "bg-amber-50 text-amber-600",     text: "text-amber-600",   stroke: "#d97706" },
  sky:     { chip: "bg-sky-50 text-sky-600",         text: "text-sky-600",     stroke: "#0284c7" },
};

// Status → colour + label, shared by the donut and badges.
const STATUS_META = {
  draft:            { label: "Draft",    color: "#9ca3af" },
  pending_approval: { label: "Pending",  color: "#f59e0b" },
  approved:         { label: "Approved", color: "#2563eb" },
  live:             { label: "Live",     color: "#10b981" },
  completed:        { label: "Completed", color: "#0ea5e9" },
} as const;
type CampaignStatus = keyof typeof STATUS_META;
const STATUS_ORDER: CampaignStatus[] = ["live", "approved", "pending_approval", "draft", "completed"];

const CAMPAIGN_BADGE: Record<CampaignStatus, { cls: string; bar: string }> = {
  draft: { cls: "bg-gray-100 text-gray-600", bar: "bg-gray-300" },
  pending_approval: { cls: "bg-amber-50 text-amber-700", bar: "bg-amber-400" },
  approved: { cls: "bg-blue-50 text-blue-700", bar: "bg-blue-400" },
  live: { cls: "bg-emerald-50 text-emerald-700", bar: "bg-emerald-500" },
  completed: { cls: "bg-sky-50 text-sky-700", bar: "bg-sky-400" },
};

// Flat, muted avatar tints (no gradients).
const AVATAR_TINT = ["bg-blue-100 text-blue-700", "bg-emerald-100 text-emerald-700", "bg-sky-100 text-sky-700", "bg-amber-100 text-amber-700", "bg-rose-100 text-rose-700", "bg-gray-100 text-gray-700"];
const SPACE_COLORS = ["#2563eb", "#0f766e", "#d97706", "#7c3aed", "#db2777", "#0891b2", "#65a30d"];
const SECTION_COLORS = ["#2563eb", "#0ea5e9", "#7c3aed", "#0f766e", "#d97706", "#db2777", "#65a30d"];

const money = (n: number, c = "OMR") => `${c} ${n.toLocaleString()}`;
const initials = (name: string) => name.split(" ").map((w) => w[0]).join("").slice(0, 2).toUpperCase();
const card = "rounded-xl border border-gray-200 bg-white shadow-apple";
const headRow = "flex items-center gap-2 px-5 py-3.5 border-b border-gray-100";
const headTitle = "text-sm font-semibold text-gray-800";

// ─────────────────────────────────────────────────────────────────────

export function ClickUpDashboard() {
  // Real data — campaigns, spaces, and budget overview.
  const { data: spaces } = useQuery({ queryKey: ["spaces"], queryFn: listSpaces });
  const { data: overview } = useQuery({ queryKey: ["budget-overview"], queryFn: getBudgetOverview });
  const { data: campaigns } = useQuery({ queryKey: ["campaigns"], queryFn: () => listCampaigns() });

  // Members across every space the user can see (one query per space).
  const memberQueries = useQueries({
    queries: (spaces ?? []).map((s) => ({
      queryKey: ["space-members", s.id],
      queryFn: () => listSpaceMembers(s.id),
    })),
  });

  const greeting = (() => { const h = new Date().getHours(); return h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening"; })();
  const today = new Date().toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" });

  // ── Campaign metrics (real) ─────────────────────────────────────────
  const all = campaigns ?? [];
  const total = all.length;
  const countOf = (s: CampaignStatus) => all.filter((c) => c.status === s).length;
  const live = countOf("live");
  const pending = countOf("pending_approval");
  const pctOf = (n: number) => (total ? Math.round((n / total) * 100) : 0);

  // ── Budget (real) ───────────────────────────────────────────────────
  const orgTotal = Number(overview?.org_total ?? 0);
  const orgSpent = Number(overview?.org_spent ?? 0);
  const budgetPct = orgTotal ? Math.round((orgSpent / orgTotal) * 100) : 0;
  const spaceBudgets = (overview?.spaces ?? []).filter((s) => Number(s.total_amount) > 0);

  const spaceCount = spaces?.length ?? 0;

  // ── KPI cards (real) ────────────────────────────────────────────────
  const kpis: { label: string; value: string; icon: LucideIcon; accent: Accent; sub: string; barPct: number }[] = [
    { label: "Total Campaigns", value: String(total), icon: Megaphone, accent: "blue", sub: `across ${spaceCount} space${spaceCount === 1 ? "" : "s"}`, barPct: 100 },
    { label: "Live", value: String(live), icon: TrendingUp, accent: "emerald", sub: total ? `${pctOf(live)}% of all` : "none yet", barPct: pctOf(live) },
    { label: "Pending Approval", value: String(pending), icon: Clock, accent: "amber", sub: pending ? "Needs review" : "All clear", barPct: pctOf(pending) },
    { label: "Budget Used", value: `${budgetPct}%`, icon: Wallet, accent: "sky", sub: orgTotal ? `${orgSpent.toLocaleString()} / ${orgTotal.toLocaleString()} OMR` : "no budget set", barPct: budgetPct },
  ];

  // ── Status donut (real) — campaign status breakdown ─────────────────
  const statusSegs = STATUS_ORDER.map((k) => ({ k, label: STATUS_META[k].label, color: STATUS_META[k].color, c: countOf(k) }));
  let acc = 0;
  const conic = total === 0
    ? "#e5e7eb 0% 100%"
    : statusSegs.map((d) => { const start = (acc / total) * 100; acc += d.c; return `${d.color} ${start}% ${(acc / total) * 100}%`; }).join(", ");

  // ── Recent campaigns (real) ─────────────────────────────────────────
  const recentCampaigns = [...all]
    .sort((a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime())
    .slice(0, 6);

  // ── Projects per section/space — clickable bar chart (real) ─────────
  const sectionData = (spaces ?? []).map((s, i) => ({
    id: s.id,
    name: s.name,
    count: all.filter((c) => c.space_id === s.id).length,
    color: SECTION_COLORS[i % SECTION_COLORS.length]!,
  }));
  const sectionMax = Math.max(1, ...sectionData.map((d) => d.count));

  // ── People across spaces (real) — deduped by user ───────────────────
  const peopleMap = new Map<string, { name: string; role: string; spaceName: string; spaceId: string }>();
  memberQueries.forEach((q, i) => {
    const sp = spaces?.[i];
    if (!sp) return;
    (q.data ?? []).forEach((m) => {
      if (!peopleMap.has(m.user_id)) {
        peopleMap.set(m.user_id, { name: m.display_name || "Member", role: m.role, spaceName: sp.name, spaceId: sp.id });
      }
    });
  });
  const people = [...peopleMap.values()];

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="pb-1">
        <p className="text-xs font-medium text-gray-400">{today}</p>
        <h1 className="mt-0.5 text-3xl font-semibold tracking-tight text-gray-900">{greeting}</h1>
      </div>

      {/* KPI grid (real) */}
      <div className="grid gap-3.5" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))" }}>
        {kpis.map((k) => {
          const a = ACCENT[k.accent];
          return (
            <div key={k.label} className={`${card} p-4 transition-shadow hover:shadow-apple-lg`}>
              <div className="flex items-start justify-between">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-gray-400">{k.label}</p>
                <span className={`flex h-9 w-9 items-center justify-center rounded-xl ${a.chip}`}><k.icon size={16} /></span>
              </div>
              <p className="mt-1.5 text-3xl font-semibold tabular-nums tracking-tight text-gray-900">{k.value}</p>
              <p className={`text-xs font-medium ${a.text}`}>{k.sub}</p>
              <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-gray-100">
                <div className="h-full rounded-full transition-all" style={{ width: `${Math.min(100, k.barPct)}%`, background: a.stroke }} />
              </div>
            </div>
          );
        })}
      </div>

      {/* Projects by section + status donut */}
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
          <div className={headRow}><CheckCircle2 size={14} className="text-gray-400" /><h3 className={headTitle}>Campaign status</h3></div>
          {total === 0 ? (
            <div className="flex flex-col items-center gap-2 px-5 py-10">
              <p className="text-sm text-gray-400">No campaigns yet.</p>
              <Link href="/campaigns" className="rounded-lg bg-gray-900 px-3.5 py-1.5 text-sm font-semibold text-white hover:bg-gray-800">Create a campaign</Link>
            </div>
          ) : (
            <div className="flex items-center gap-5 px-5 py-5">
              <div className="relative h-28 w-28 shrink-0">
                <div className="h-28 w-28 rounded-full" style={{ background: `conic-gradient(${conic})` }} />
                <div className="absolute inset-[13px] flex flex-col items-center justify-center rounded-full bg-white">
                  <span className="text-xl font-semibold text-gray-900">{total}</span>
                  <span className="text-[10px] text-gray-400">campaigns</span>
                </div>
              </div>
              <div className="space-y-1.5">
                {statusSegs.filter((d) => d.c > 0).map((d) => (
                  <div key={d.k} className="flex items-center gap-2 text-xs">
                    <span className="h-2.5 w-2.5 rounded-full" style={{ background: d.color }} />
                    <span className="text-gray-600">{d.label}</span>
                    <span className="ml-auto font-semibold text-gray-800">{d.c}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Budget allocation — how the org budget is split across spaces (real) */}
      <div className={`${card} p-6`}>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-gray-400">Total budget</p>
            <p className="mt-1 text-[40px] font-semibold leading-none tracking-tight text-gray-900">
              {orgTotal.toLocaleString()}<span className="ml-1.5 align-top text-base font-medium text-gray-300">OMR</span>
            </p>
          </div>
          <div className="flex gap-6 text-right">
            <div>
              <p className="text-2xl font-semibold tracking-tight text-gray-900">{money(orgSpent)}</p>
              <p className="text-[11px] text-gray-400">{budgetPct}% spent</p>
            </div>
            <div>
              <p className="text-2xl font-semibold tracking-tight text-gray-900">{money(Math.max(0, orgTotal - orgSpent))}</p>
              <p className="text-[11px] text-gray-400">remaining</p>
            </div>
          </div>
        </div>

        {spaceBudgets.length > 0 ? (
          <>
            {/* Allocation split — each space's SHARE of the total budget */}
            <p className="mb-1.5 mt-5 text-[11px] font-semibold uppercase tracking-wider text-gray-400">How the budget is split</p>
            <div className="flex h-7 w-full overflow-hidden rounded-lg bg-gray-100">
              {spaceBudgets.map((s, i) => {
                const sharePct = (Number(s.total_amount) / orgTotal) * 100;
                const color = SPACE_COLORS[i % SPACE_COLORS.length];
                return (
                  <div key={s.space_id}
                    className="flex h-full items-center justify-center overflow-hidden text-[10px] font-semibold text-white"
                    style={{ width: `${sharePct}%`, background: color }}
                    title={`${s.name}: ${money(Number(s.total_amount))} (${Math.round(sharePct)}% of total)`}>
                    {sharePct >= 9 ? `${Math.round(sharePct)}%` : ""}
                  </div>
                );
              })}
            </div>

            {/* Per-space breakdown: share of total + spend within the space */}
            <div className="mt-4 space-y-2">
              {spaceBudgets.map((s, i) => {
                const t = Number(s.total_amount), spent = Number(s.spent_amount);
                const sharePct = Math.round((t / orgTotal) * 100);
                const color = SPACE_COLORS[i % SPACE_COLORS.length];
                return (
                  <Link key={s.space_id} href={`/spaces/${s.space_id}`}
                    className="group block rounded-xl border border-gray-100 px-3.5 py-3 transition-colors hover:bg-gray-50">
                    <div className="flex items-center gap-2.5">
                      <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: color }} />
                      <span className="min-w-0 flex-1 truncate text-sm font-medium text-gray-800">{s.name}</span>
                      <span className="shrink-0 rounded-md px-1.5 py-0.5 text-[11px] font-semibold" style={{ background: `${color}1a`, color }}>
                        {sharePct}% of total
                      </span>
                      <span className="hidden shrink-0 text-sm font-semibold tabular-nums text-gray-900 sm:block">{money(t)}</span>
                      <ChevronRight size={14} className="shrink-0 text-gray-300 group-hover:text-gray-500" />
                    </div>
                    {/* Spend within this space's own allocation */}
                    <div className="mt-2 flex items-center gap-2.5 pl-5">
                      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-gray-100">
                        <div className="h-full rounded-full" style={{ width: `${Math.min(100, s.utilization_pct)}%`, background: color }} />
                      </div>
                      <span className="shrink-0 text-[11px] text-gray-400">
                        {money(spent)} spent · {Math.round(s.utilization_pct)}% used
                      </span>
                    </div>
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

      {/* People assigned (real — deduped members across your spaces) */}
      <div className={card}>
        <div className={headRow}>
          <Users size={14} className="text-gray-400" /><h3 className={headTitle}>People assigned</h3>
          {people.length > 0 && <span className="ml-auto text-xs text-gray-400">{people.length} {people.length === 1 ? "member" : "members"}</span>}
        </div>
        {people.length === 0 ? (
          <div className="flex flex-col items-center gap-2 px-5 py-10">
            <p className="text-sm text-gray-400">No people assigned to your spaces yet.</p>
            <Link href="/spaces" className="rounded-lg bg-gray-900 px-3.5 py-1.5 text-sm font-semibold text-white hover:bg-gray-800">Invite to a space</Link>
          </div>
        ) : (
          <div className="grid gap-2.5 p-4 sm:grid-cols-2 lg:grid-cols-3">
            {people.map((m, i) => (
              <Link key={`${m.spaceId}-${m.name}-${i}`} href={`/spaces/${m.spaceId}`}
                className="flex items-center gap-3 rounded-xl border border-gray-100 p-3 transition-colors hover:bg-gray-50">
                <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-xs font-bold ${AVATAR_TINT[i % AVATAR_TINT.length]}`}>{initials(m.name)}</span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-gray-900">{m.name}</p>
                  <p className="truncate text-xs capitalize text-gray-400">{m.role} · {m.spaceName}</p>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>

      {/* Recent campaigns (real, click to view details) */}
      <div className={card}>
        <div className={headRow}>
          <Megaphone size={14} className="text-gray-400" /><h3 className={headTitle}>Recent campaigns</h3>
          <Link href="/campaigns" className="ml-auto flex items-center gap-0.5 text-xs font-medium text-blue-600 hover:underline">View all <ArrowRight size={11} /></Link>
        </div>
        <div className="divide-y divide-gray-50">
          {recentCampaigns.map((c: Campaign) => {
            const b = CAMPAIGN_BADGE[c.status] ?? CAMPAIGN_BADGE.draft;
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
