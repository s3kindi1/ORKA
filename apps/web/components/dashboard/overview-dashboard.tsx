"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import {
  Megaphone, TrendingUp, TrendingDown, Clock, Wallet, Sparkles, Pin, Mic,
  BarChart3, PieChart, Boxes, Package, Users, Wrench, type LucideIcon,
} from "lucide-react";
import {
  listCampaigns, listSpaces, getBudgetOverview,
  type Campaign,
} from "@/lib/api";

// ── Helpers ───────────────────────────────────────────────────────────

const card = "rounded-[18px] border border-gray-100 bg-white shadow-[0_1px_3px_rgba(0,0,0,0.04)]";
const money = (n: number, c = "OMR") => `${c} ${Math.round(n).toLocaleString()}`;
const compact = (n: number) => {
  if (n >= 1e6) return `${(n / 1e6).toFixed(1).replace(/\.0$/, "")}M`;
  if (n >= 1e3) return `${Math.round(n / 1e3)}K`;
  return String(Math.round(n));
};

const PALETTE = ["#3b82f6", "#22c55e", "#eab308", "#8b5cf6", "#ec4899", "#06b6d4", "#f97316"];

// Big number with greyed thousands group (matches the reference look).
function BigNum({ n }: { n: number }) {
  const s = n.toLocaleString();
  const i = s.indexOf(",");
  if (i === -1) return <>{s}</>;
  return <>{s.slice(0, i)}<span className="text-gray-300">{s.slice(i)}</span></>;
}

// Catmull-Rom → cubic-bezier smoothing for line charts.
function smoothPath(pts: [number, number][]): string {
  if (pts.length === 0) return "";
  if (pts.length === 1) return `M ${pts[0]![0]} ${pts[0]![1]}`;
  let d = `M ${pts[0]![0]} ${pts[0]![1]}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] ?? pts[i]!;
    const p1 = pts[i]!;
    const p2 = pts[i + 1]!;
    const p3 = pts[i + 2] ?? p2;
    d += ` C ${p1[0] + (p2[0] - p0[0]) / 6} ${p1[1] + (p2[1] - p0[1]) / 6}, ${p2[0] - (p3[0] - p1[0]) / 6} ${p2[1] - (p3[1] - p1[1]) / 6}, ${p2[0]} ${p2[1]}`;
  }
  return d;
}

// Arc path for the semicircle gauge (0° = top, clockwise).
function arcPath(cx: number, cy: number, r: number, startDeg: number, endDeg: number): string {
  const pol = (deg: number) => {
    const a = ((deg - 90) * Math.PI) / 180;
    return [cx + r * Math.cos(a), cy + r * Math.sin(a)] as const;
  };
  const [sx, sy] = pol(endDeg);
  const [ex, ey] = pol(startDeg);
  const large = endDeg - startDeg <= 180 ? 0 : 1;
  return `M ${sx} ${sy} A ${r} ${r} 0 ${large} 0 ${ex} ${ey}`;
}

// ── KPI card ──────────────────────────────────────────────────────────

function Kpi({ dot, label, value, sub, up }: { dot: string; label: string; value: number; sub: string; up: boolean }) {
  return (
    <div className={`${card} p-5`}>
      <div className="flex items-center gap-2">
        <span className="h-2 w-2 rounded-full" style={{ background: dot }} />
        <span className="text-sm font-medium text-gray-500">{label}</span>
      </div>
      <p className="mt-3 text-[2.5rem] font-semibold leading-none tracking-tight text-gray-900 tabular-nums">
        <BigNum n={value} />
      </p>
      <p className="mt-3 flex items-center gap-1.5 text-xs text-gray-400">
        {up ? <TrendingUp size={13} className="text-emerald-500" /> : <TrendingDown size={13} className="text-rose-500" />}
        {sub}
      </p>
    </div>
  );
}

// ── AI launcher panel ─────────────────────────────────────────────────

const AI_CARDS: { icon: LucideIcon; tint: string; title: string; body: string; href: string }[] = [
  { icon: Wallet, tint: "bg-blue-50", title: "Budget", body: "See where your budget is allocated across spaces and how much is left.", href: "/budgets" },
  { icon: TrendingUp, tint: "bg-emerald-50", title: "Campaigns", body: "Review which campaigns are live, pending approval, or need attention.", href: "/campaigns" },
  { icon: PieChart, tint: "bg-pink-50", title: "Spend", body: "Spot the spaces with the highest spend and any over-budget categories.", href: "/spaces" },
];

function AiPanel() {
  return (
    <div className={`${card} flex flex-col p-5`}>
      <div className="flex items-center justify-between">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-violet-50 px-2.5 py-1 text-xs font-semibold text-violet-600">
          <Sparkles size={12} /> ORKA AI
        </span>
        <button className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2.5 py-1 text-xs font-medium text-blue-600">
          <Pin size={11} /> Pin
        </button>
      </div>

      <p className="mt-4 flex items-center gap-2 text-base font-semibold text-gray-900">
        <span>🦊</span> Ask me anything
      </p>

      <div className="mt-3 flex-1 space-y-2.5">
        {AI_CARDS.map((c) => (
          <Link key={c.title} href={c.href} className={`block rounded-2xl ${c.tint} p-3 transition-opacity hover:opacity-80`}>
            <p className="flex items-center gap-1.5 text-sm font-semibold text-gray-800"><c.icon size={14} /> {c.title}</p>
            <p className="mt-1 text-xs leading-relaxed text-gray-500">{c.body}</p>
          </Link>
        ))}
      </div>

      <Link href="/campaigns" className="mt-3 flex items-center gap-2 rounded-full border border-gray-200 bg-white px-3 py-2.5">
        <span className="flex h-6 w-6 items-center justify-center rounded-full bg-violet-100 text-violet-600"><Sparkles size={12} /></span>
        <span className="flex-1 text-sm text-gray-400">Just ask me anything!</span>
        <Mic size={15} className="text-gray-400" />
      </Link>
    </div>
  );
}

// ── Performance: cumulative campaign activity (real) ──────────────────

function PerformanceCard({ campaigns }: { campaigns: Campaign[] }) {
  const now = new Date();
  const buckets = Array.from({ length: 6 }, (_, k) => {
    const i = 5 - k;
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    return { label: d.toLocaleString("en-US", { month: "short" }), end: new Date(d.getFullYear(), d.getMonth() + 1, 0, 23, 59, 59) };
  });
  const created = buckets.map((b) => campaigns.filter((c) => new Date(c.created_at) <= b.end).length);
  const approved = buckets.map((b) => campaigns.filter((c) => c.approved_at && new Date(c.approved_at!) <= b.end).length);
  const maxY = Math.max(1, ...created);

  const w = 460, h = 200, padL = 30, padR = 12, padT = 14, padB = 26;
  const innerW = w - padL - padR, innerH = h - padT - padB;
  const xAt = (i: number) => padL + (i / (buckets.length - 1)) * innerW;
  const yAt = (v: number) => padT + innerH - (v / maxY) * innerH;
  const pts = (s: number[]) => s.map((v, i) => [xAt(i), yAt(v)] as [number, number]);
  const lastIdx = buckets.length - 1;

  const SERIES = [
    { key: "Created", color: "#3b82f6", data: created },
    { key: "Approved", color: "#22c55e", data: approved },
  ];

  return (
    <div className={`${card} p-5`}>
      <div className="flex items-center justify-between">
        <h3 className="text-base font-semibold text-gray-900">Campaign activity</h3>
        <span className="text-gray-300">↗</span>
      </div>
      <svg viewBox={`0 0 ${w} ${h}`} className="mt-3 h-[200px] w-full">
        {[0, 0.5, 1].map((g) => {
          const val = Math.round(maxY * (1 - g));
          return (
            <g key={g}>
              <line x1={padL} x2={w - padR} y1={padT + g * innerH} y2={padT + g * innerH} stroke="#f1f5f9" />
              <text x={padL - 6} y={padT + g * innerH + 3} textAnchor="end" fontSize="10" fill="#cbd5e1">{val}</text>
            </g>
          );
        })}
        {SERIES.map((s) => (
          <path key={s.key} d={smoothPath(pts(s.data))} fill="none" stroke={s.color} strokeWidth="2.5" strokeLinecap="round" />
        ))}
        {/* marker on the latest Created point */}
        <circle cx={xAt(lastIdx)} cy={yAt(created[lastIdx]!)} r="4" fill="#3b82f6" stroke="white" strokeWidth="2" />
        {buckets.map((b, i) => (
          <text key={i} x={xAt(i)} y={h - 8} textAnchor="middle" fontSize="10" fill="#9ca3af">{b.label}</text>
        ))}
      </svg>
      <div className="mt-1 flex items-center gap-4">
        {SERIES.map((s) => (
          <span key={s.key} className="flex items-center gap-1.5 text-xs text-gray-500">
            <span className="h-2 w-2 rounded-full" style={{ background: s.color }} /> {s.key}
          </span>
        ))}
      </div>
    </div>
  );
}

// ── Budget-used liquid gauge (real) ───────────────────────────────────

function LiquidGauge({ pct }: { pct: number }) {
  const clamped = Math.max(0, Math.min(100, pct));
  const waterY = 100 - clamped; // 0% used → water at bottom
  return (
    <div className="relative mx-auto h-44 w-44">
      <svg viewBox="0 0 100 100" className="h-full w-full">
        <defs>
          <clipPath id="liquid-clip"><circle cx="50" cy="50" r="47" /></clipPath>
        </defs>
        <circle cx="50" cy="50" r="47" fill="#eff6ff" />
        <g clipPath="url(#liquid-clip)">
          <path d={`M0 ${waterY} Q 25 ${waterY - 4} 50 ${waterY} T 100 ${waterY} V 100 H 0 Z`} fill="#93c5fd" />
          <path d={`M0 ${waterY + 2} Q 25 ${waterY + 6} 50 ${waterY + 2} T 100 ${waterY + 2} V 100 H 0 Z`} fill="#3b82f6" opacity="0.9" />
        </g>
        <circle cx="50" cy="50" r="47" fill="none" stroke="#e5e7eb" strokeWidth="2" />
      </svg>
      <div className="absolute inset-0 flex items-center justify-center">
        <span className={`text-3xl font-semibold ${clamped > 55 ? "text-white" : "text-gray-900"}`}>{Math.round(clamped)}%</span>
      </div>
    </div>
  );
}

// ── Allocation semicircle gauge (real) ────────────────────────────────

function AllocationGauge({ segments, centerLabel }: { segments: { name: string; value: number; color: string }[]; centerLabel: string }) {
  const total = segments.reduce((s, x) => s + x.value, 0) || 1;
  const cx = 100, cy = 95, r = 78;
  let acc = 0;
  const gapDeg = 3;
  return (
    <div className="relative">
      <svg viewBox="0 0 200 110" className="w-full">
        {/* track */}
        <path d={arcPath(cx, cy, r, -90, 90)} fill="none" stroke="#f1f5f9" strokeWidth="14" strokeLinecap="round" />
        {segments.map((seg, i) => {
          const start = -90 + (acc / total) * 180;
          acc += seg.value;
          const end = -90 + (acc / total) * 180 - (i < segments.length - 1 ? gapDeg : 0);
          if (end <= start) return null;
          return <path key={seg.name} d={arcPath(cx, cy, r, start, end)} fill="none" stroke={seg.color} strokeWidth="14" strokeLinecap="round" />;
        })}
      </svg>
      <div className="absolute inset-x-0 bottom-1 flex flex-col items-center">
        <span className="text-2xl font-semibold text-gray-900">{centerLabel}</span>
        <span className="text-xs text-gray-400">Total budget</span>
      </div>
    </div>
  );
}

// ── Spending table (real) ─────────────────────────────────────────────

const ROW_ICONS: LucideIcon[] = [Package, Megaphone, Users, BarChart3, Wrench, Boxes];

function SpendingTable({ rows }: { rows: { name: string; spent: number; over: boolean; color: string }[] }) {
  return (
    <div className={`${card} p-5`}>
      <div className="flex items-center justify-between">
        <h3 className="text-base font-semibold text-gray-900">Spending</h3>
        <span className="text-gray-300">↗</span>
      </div>
      <div className="mt-4 grid grid-cols-[1fr_auto_auto] gap-x-4 text-[11px] font-medium uppercase tracking-wider text-gray-400">
        <span>Space</span><span className="text-right">Spent</span><span className="text-right">Status</span>
      </div>
      <div className="mt-1 divide-y divide-gray-50">
        {rows.map((r, i) => {
          const Icon = ROW_ICONS[i % ROW_ICONS.length]!;
          return (
            <div key={r.name} className="grid grid-cols-[1fr_auto_auto] items-center gap-x-4 py-2.5">
              <span className="flex items-center gap-2.5 truncate">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg" style={{ background: `${r.color}1a`, color: r.color }}><Icon size={14} /></span>
                <span className="truncate text-sm font-medium text-gray-800">{r.name}</span>
              </span>
              <span className="text-right text-sm tabular-nums text-gray-700">{money(r.spent)}</span>
              <span className="flex items-center justify-end gap-1.5 text-sm">
                <span className={`h-1.5 w-1.5 rounded-full ${r.over ? "bg-rose-500" : "bg-emerald-500"}`} />
                <span className="text-gray-500">{r.over ? "Over Budget" : "Within Budget"}</span>
              </span>
            </div>
          );
        })}
        {rows.length === 0 && <p className="py-6 text-center text-sm text-gray-400">No space spending yet.</p>}
      </div>
    </div>
  );
}

// ── Dashboard ─────────────────────────────────────────────────────────

export function OverviewDashboard() {
  const { data: spaces } = useQuery({ queryKey: ["spaces"], queryFn: listSpaces });
  const { data: overview } = useQuery({ queryKey: ["budget-overview"], queryFn: getBudgetOverview });
  const { data: campaigns } = useQuery({ queryKey: ["campaigns"], queryFn: () => listCampaigns() });

  const all = campaigns ?? [];
  const total = all.length;
  const live = all.filter((c) => c.status === "live").length;
  const pending = all.filter((c) => c.status === "pending_approval").length;
  const spaceCount = spaces?.length ?? 0;

  const orgTotal = Number(overview?.org_total ?? 0);
  const orgSpent = Number(overview?.org_spent ?? 0);
  const budgetPct = orgTotal ? (orgSpent / orgTotal) * 100 : 0;
  const spaceBudgets = (overview?.spaces ?? []).filter((s) => Number(s.total_amount) > 0);

  const segments = spaceBudgets.map((s, i) => ({ name: s.name, value: Number(s.total_amount), color: PALETTE[i % PALETTE.length]! }));
  const spendRows = spaceBudgets
    .map((s, i) => ({ name: s.name, spent: Number(s.spent_amount), over: Number(s.spent_amount) > Number(s.total_amount), color: PALETTE[i % PALETTE.length]! }))
    .sort((a, b) => b.spent - a.spent)
    .slice(0, 6);
  const maxSpend = Math.max(1, ...spaceBudgets.map((s) => Number(s.spent_amount)));

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:[grid-auto-rows:min-content]">
      {/* Row 1 — KPIs + AI panel */}
      <div className="lg:col-span-3"><Kpi dot="#f97316" label="Total Campaigns" value={total} sub={`across ${spaceCount} space${spaceCount === 1 ? "" : "s"}`} up /></div>
      <div className="lg:col-span-3"><Kpi dot="#22c55e" label="Live" value={live} sub={total ? `${Math.round((live / total) * 100)}% of all campaigns` : "none yet"} up={live > 0} /></div>
      <div className="lg:col-span-3"><Kpi dot="#ec4899" label="Pending Approval" value={pending} sub={pending ? "need review" : "all clear"} up={pending === 0} /></div>
      <div className="lg:col-span-3 lg:row-span-2"><AiPanel /></div>

      {/* Row 2 — Total Budget + Performance */}
      <div className={`${card} p-5 lg:col-span-4`}>
        <div className="flex items-center justify-between">
          <h3 className="text-base font-semibold text-gray-900">Total Budget</h3>
          <span className="text-gray-300">↗</span>
        </div>
        <p className="mt-3 text-3xl font-semibold tracking-tight text-gray-900">{compact(orgTotal)}<span className="ml-1 text-base font-medium text-gray-300">OMR</span></p>
        <span className="mt-2 inline-flex items-center gap-1 rounded-full bg-gray-100 px-2 py-0.5 text-xs font-medium text-gray-600">
          <TrendingUp size={11} className="text-emerald-500" /> {Math.round(budgetPct)}% spent
        </span>
        {/* per-space spend bars */}
        <div className="mt-5 flex h-24 items-end gap-1.5">
          {spaceBudgets.length === 0 ? (
            <p className="text-sm text-gray-400">No space budgets yet.</p>
          ) : spaceBudgets.map((s, i) => (
            <div key={s.space_id} title={`${s.name}: ${money(Number(s.spent_amount))}`}
              className="flex-1 rounded-t-md" style={{ height: `${Math.max(4, (Number(s.spent_amount) / maxSpend) * 100)}%`, background: PALETTE[i % PALETTE.length] }} />
          ))}
        </div>
        {/* allocation split bar + legend */}
        {spaceBudgets.length > 0 && (
          <>
            <div className="mt-4 flex h-1.5 w-full overflow-hidden rounded-full bg-gray-100">
              {spaceBudgets.map((s, i) => (
                <div key={s.space_id} style={{ width: `${(Number(s.total_amount) / orgTotal) * 100}%`, background: PALETTE[i % PALETTE.length] }} />
              ))}
            </div>
            <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5">
              {spaceBudgets.slice(0, 4).map((s, i) => (
                <span key={s.space_id} className="flex items-center gap-1.5 text-xs text-gray-500">
                  <span className="h-2 w-2 rounded-full" style={{ background: PALETTE[i % PALETTE.length] }} /> {s.name}
                </span>
              ))}
            </div>
          </>
        )}
      </div>

      <div className="lg:col-span-5"><PerformanceCard campaigns={all} /></div>

      {/* Row 3 — Budget used + Spending + Allocation */}
      <div className={`${card} p-5 lg:col-span-3`}>
        <div className="flex items-center justify-between">
          <h3 className="text-base font-semibold text-gray-900">Budget Used</h3>
          <span className="text-gray-300">↗</span>
        </div>
        <div className="mt-3"><LiquidGauge pct={budgetPct} /></div>
        <p className="mt-3 text-2xl font-semibold tracking-tight text-gray-900">{money(orgSpent)}</p>
        <div className="mt-2 flex items-center gap-4">
          <span className="flex items-center gap-1.5 text-xs text-gray-500"><span className="h-2 w-2 rounded-full bg-blue-500" /> Spent</span>
          <span className="flex items-center gap-1.5 text-xs text-gray-500"><span className="h-2 w-2 rounded-full bg-blue-100" /> Remaining {money(Math.max(0, orgTotal - orgSpent))}</span>
        </div>
      </div>

      <div className="lg:col-span-5"><SpendingTable rows={spendRows} /></div>

      <div className={`${card} p-5 lg:col-span-4`}>
        <h3 className="text-base font-semibold text-gray-900">Budget Allocation</h3>
        <div className="mt-4">
          {segments.length > 0 ? (
            <AllocationGauge segments={segments} centerLabel={`${compact(orgTotal)}`} />
          ) : (
            <p className="py-10 text-center text-sm text-gray-400">No allocations yet.</p>
          )}
        </div>
        <div className="mt-3 flex flex-wrap justify-center gap-x-4 gap-y-1.5">
          {segments.slice(0, 4).map((s) => (
            <span key={s.name} className="flex items-center gap-1.5 text-xs text-gray-500">
              <span className="h-2 w-2 rounded-full" style={{ background: s.color }} /> {s.name}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
