"use client";

import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  DollarSign,
  Plus,
  CheckCircle,
  Clock,
  AlertTriangle,
} from "lucide-react";
import {
  listBudgets,
  listCampaigns,
  createBudget,
  allocateBudget,
  approveBudget,
  type Budget,
  type Campaign,
} from "@/lib/api";

// ── Helpers ───────────────────────────────────────────────────────────

function pct(part: string, total: string) {
  const t = parseFloat(total);
  return t ? Math.min(100, (parseFloat(part) / t) * 100) : 0;
}

function fmt(n: string | number, currency = "OMR") {
  return `${currency} ${Number(n).toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

const STATUS_STYLE: Record<string, { label: string; color: string; icon: React.ElementType }> = {
  draft:    { label: "Draft",    color: "text-slate-400",   icon: Clock },
  approved: { label: "Approved", color: "text-emerald-400", icon: CheckCircle },
  closed:   { label: "Closed",   color: "text-slate-500",   icon: CheckCircle },
};

// ── Create modal ──────────────────────────────────────────────────────

function CreateModal({ campaigns, onClose }: { campaigns: Campaign[]; onClose: () => void }) {
  const qc = useQueryClient();
  const [form, setForm] = useState({ name: "", total_amount: "", currency: "OMR", campaign_id: "" });

  const mut = useMutation({
    mutationFn: createBudget,
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["budgets"] }); onClose(); },
  });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
      <div className="w-full max-w-md rounded-xl border border-slate-700 bg-slate-900 p-6 shadow-2xl">
        <h2 className="mb-5 text-base font-semibold text-white">New Budget</h2>
        <div className="space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-400">Name *</label>
            <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="Q3 Marketing Budget"
              className="w-full rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-violet-500 focus:outline-none" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-400">Total Amount *</label>
              <input value={form.total_amount} onChange={(e) => setForm({ ...form, total_amount: e.target.value })}
                type="number" placeholder="50000"
                className="w-full rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-violet-500 focus:outline-none" />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-400">Currency</label>
              <select value={form.currency} onChange={(e) => setForm({ ...form, currency: e.target.value })}
                className="w-full rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-sm text-white focus:border-violet-500 focus:outline-none">
                {["OMR", "AED", "SAR", "USD"].map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-400">Link to Campaign (optional)</label>
            <select value={form.campaign_id} onChange={(e) => setForm({ ...form, campaign_id: e.target.value })}
              className="w-full rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-sm text-white focus:border-violet-500 focus:outline-none">
              <option value="">— No campaign —</option>
              {campaigns.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
          {mut.error && <p className="text-sm text-rose-400">{(mut.error as Error).message}</p>}
          <div className="flex gap-3 pt-2">
            <button onClick={onClose} className="flex-1 rounded-lg border border-slate-700 px-4 py-2 text-sm text-slate-300 hover:bg-slate-800">Cancel</button>
            <button disabled={!form.name || !form.total_amount || mut.isPending}
              onClick={() => mut.mutate({ name: form.name, total_amount: form.total_amount, currency: form.currency, ...(form.campaign_id ? { campaign_id: form.campaign_id } : {}) })}
              className="flex-1 rounded-lg bg-violet-600 px-4 py-2 text-sm font-semibold text-white hover:bg-violet-500 disabled:opacity-50">
              {mut.isPending ? "Creating…" : "Create"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// ── Allocate modal ────────────────────────────────────────────────────

function AllocateModal({ budget, onClose }: { budget: Budget; onClose: () => void }) {
  const qc = useQueryClient();
  const remaining = parseFloat(budget.total_amount) - parseFloat(budget.allocated_amount);
  const [amount, setAmount] = useState("");
  const [costCenter, setCostCenter] = useState("");

  const mut = useMutation({
    mutationFn: () => allocateBudget(budget.id, amount, costCenter || undefined),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["budgets"] }); onClose(); },
  });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
      <div className="w-full max-w-sm rounded-xl border border-slate-700 bg-slate-900 p-6 shadow-2xl">
        <h2 className="mb-1 text-base font-semibold text-white">Allocate Budget</h2>
        <p className="mb-5 text-sm text-slate-400">Available: {fmt(remaining, budget.currency)}</p>
        <div className="space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-400">Amount *</label>
            <input value={amount} onChange={(e) => setAmount(e.target.value)}
              type="number" placeholder="5000" max={remaining}
              className="w-full rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-violet-500 focus:outline-none" />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-400">Cost Centre (optional)</label>
            <input value={costCenter} onChange={(e) => setCostCenter(e.target.value)}
              placeholder="Digital Media"
              className="w-full rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-violet-500 focus:outline-none" />
          </div>
          {mut.error && <p className="text-sm text-rose-400">{(mut.error as Error).message}</p>}
          <div className="flex gap-3 pt-2">
            <button onClick={onClose} className="flex-1 rounded-lg border border-slate-700 px-4 py-2 text-sm text-slate-300 hover:bg-slate-800">Cancel</button>
            <button disabled={!amount || mut.isPending} onClick={() => mut.mutate()}
              className="flex-1 rounded-lg bg-violet-600 px-4 py-2 text-sm font-semibold text-white hover:bg-violet-500 disabled:opacity-50">
              {mut.isPending ? "Allocating…" : "Allocate"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// ── Budget card ───────────────────────────────────────────────────────

function BudgetCard({ b, campaign, onAllocate }: { b: Budget; campaign?: Campaign; onAllocate: () => void }) {
  const qc = useQueryClient();
  const allocPct = pct(b.allocated_amount, b.total_amount);
  const actualPct = pct(b.actual_spend, b.total_amount);
  const isOver80 = actualPct >= 80;

  const approve = useMutation({
    mutationFn: () => approveBudget(b.id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["budgets"] }),
  });

  const s = STATUS_STYLE[b.status] ?? STATUS_STYLE["draft"]!;
  const SIcon = s.icon;

  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900 p-5 space-y-4">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="truncate text-sm font-semibold text-white">{b.name}</h3>
          {campaign && <p className="mt-0.5 truncate text-xs text-slate-500">{campaign.name}</p>}
        </div>
        <div className={`flex items-center gap-1.5 text-xs font-medium ${s?.color ?? "text-slate-400"}`}>
          {SIcon && <SIcon size={12} />}{s?.label}
        </div>
      </div>

      <div className="text-2xl font-bold text-white">{fmt(b.total_amount, b.currency)}</div>

      {/* Allocation bar */}
      <div className="space-y-1.5">
        <div className="flex justify-between text-xs text-slate-500">
          <span>Allocated</span>
          <span className="text-slate-300">{fmt(b.allocated_amount, b.currency)} ({allocPct.toFixed(0)}%)</span>
        </div>
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
          <div className="h-full rounded-full bg-violet-500 transition-all" style={{ width: `${allocPct}%` }} />
        </div>
      </div>

      {/* Spend bar */}
      <div className="space-y-1.5">
        <div className="flex justify-between text-xs text-slate-500">
          <span>Actual Spend</span>
          <span className={isOver80 ? "font-semibold text-amber-400" : "text-slate-300"}>
            {fmt(b.actual_spend, b.currency)} ({actualPct.toFixed(0)}%)
          </span>
        </div>
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
          <div className={`h-full rounded-full transition-all ${isOver80 ? "bg-amber-500" : "bg-emerald-500"}`}
            style={{ width: `${actualPct}%` }} />
        </div>
        {isOver80 && (
          <div className="flex items-center gap-1.5 text-xs text-amber-400">
            <AlertTriangle size={11} />Spend above 80% threshold
          </div>
        )}
      </div>

      <div className="flex gap-2 pt-1">
        {b.status === "draft" && (
          <>
            <button onClick={onAllocate} className="flex-1 rounded-lg bg-violet-600/20 px-3 py-1.5 text-xs font-medium text-violet-300 hover:bg-violet-600/40">
              Allocate
            </button>
            <button disabled={approve.isPending} onClick={() => approve.mutate()}
              className="flex-1 rounded-lg border border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-300 hover:bg-slate-800 disabled:opacity-50">
              {approve.isPending ? "…" : "Approve"}
            </button>
          </>
        )}
        {b.status === "approved" && (
          <button onClick={onAllocate} className="flex-1 rounded-lg bg-violet-600/20 px-3 py-1.5 text-xs font-medium text-violet-300 hover:bg-violet-600/40">
            Allocate More
          </button>
        )}
      </div>
    </div>
  );
}

// ── Page ──────────────────────────────────────────────────────────────

export default function BudgetsPage() {
  const [showCreate, setShowCreate] = useState(false);
  const [allocating, setAllocating] = useState<Budget | null>(null);

  const { data: budgets, isLoading } = useQuery({ queryKey: ["budgets"], queryFn: () => listBudgets() });
  const { data: campaigns } = useQuery({ queryKey: ["campaigns"], queryFn: listCampaigns });

  const campaignMap = Object.fromEntries((campaigns ?? []).map((c) => [c.id, c]));
  const totalBudgeted = budgets?.reduce((s, b) => s + parseFloat(b.total_amount), 0) ?? 0;
  const totalSpent    = budgets?.reduce((s, b) => s + parseFloat(b.actual_spend), 0) ?? 0;
  const currency = budgets?.[0]?.currency ?? "OMR";

  return (
    <>
      {showCreate && <CreateModal campaigns={campaigns ?? []} onClose={() => setShowCreate(false)} />}
      {allocating && <AllocateModal budget={allocating} onClose={() => setAllocating(null)} />}

      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold text-white">Budgets</h2>
            <p className="mt-0.5 text-sm text-slate-400">
              {budgets?.length ?? 0} budgets · {fmt(totalBudgeted, currency)} total
            </p>
          </div>
          <button onClick={() => setShowCreate(true)}
            className="flex items-center gap-2 rounded-lg bg-violet-600 px-3 py-2 text-sm font-semibold text-white hover:bg-violet-500">
            <Plus size={15} />New Budget
          </button>
        </div>

        {budgets && budgets.length > 0 && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            {[
              { label: "Total Budgeted", value: fmt(totalBudgeted, currency), color: "text-white" },
              { label: "Total Spent",    value: fmt(totalSpent, currency),    color: "text-white" },
              { label: "Remaining",      value: fmt(totalBudgeted - totalSpent, currency), color: "text-emerald-400" },
            ].map(({ label, value, color }) => (
              <div key={label} className="rounded-xl border border-slate-800 bg-slate-900 p-4">
                <p className="text-xs font-medium uppercase tracking-wider text-slate-500">{label}</p>
                <p className={`mt-2 text-2xl font-bold ${color}`}>{value}</p>
              </div>
            ))}
          </div>
        )}

        {isLoading && (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {[...Array(3)].map((_, i) => <div key={i} className="h-52 animate-pulse rounded-xl bg-slate-800" />)}
          </div>
        )}

        {!isLoading && budgets?.length === 0 && (
          <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-slate-800 py-24">
            <DollarSign size={32} className="text-slate-700" />
            <p className="text-sm text-slate-500">No budgets yet.</p>
            <button onClick={() => setShowCreate(true)}
              className="rounded-lg bg-violet-600 px-4 py-2 text-sm font-semibold text-white hover:bg-violet-500">
              Create your first budget
            </button>
          </div>
        )}

        {budgets && budgets.length > 0 && (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {budgets.map((b) => (
              <BudgetCard key={b.id} b={b}
                {...(b.campaign_id && campaignMap[b.campaign_id] ? { campaign: campaignMap[b.campaign_id] } : {})}
                onAllocate={() => setAllocating(b)} />
            ))}
          </div>
        )}
      </div>
    </>
  );
}
