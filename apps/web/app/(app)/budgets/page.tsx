"use client";

import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { DollarSign, Plus, CheckCircle, Clock, AlertTriangle } from "lucide-react";
import { listBudgets, listCampaigns, createBudget, allocateBudget, approveBudget, type Budget, type Campaign } from "@/lib/api";

const inp = "w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 placeholder-gray-400 shadow-sm focus:border-violet-500 focus:outline-none focus:ring-2 focus:ring-violet-500/20";
const sel = "w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-violet-500 focus:outline-none";
const btnPrimary = "rounded-lg bg-violet-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-violet-700 disabled:opacity-50 transition-colors";
const btnSecondary = "rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors";

function pct(part: string, total: string) {
  const t = parseFloat(total); return t ? Math.min(100, (parseFloat(part) / t) * 100) : 0;
}
function fmt(n: string | number, c = "OMR") {
  return `${c} ${Number(n).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

const STATUS_STYLE: Record<string, { label: string; color: string; icon: React.ElementType }> = {
  draft:    { label: "Draft",    color: "text-gray-500",   icon: Clock },
  approved: { label: "Approved", color: "text-emerald-600", icon: CheckCircle },
  closed:   { label: "Closed",   color: "text-gray-400",   icon: CheckCircle },
};

function CreateModal({ campaigns, onClose }: { campaigns: Campaign[]; onClose: () => void }) {
  const qc = useQueryClient();
  const [form, setForm] = useState({ name: "", total_amount: "", currency: "OMR", campaign_id: "" });
  const f = (k: string, v: string) => setForm((p) => ({ ...p, [k]: v }));
  const mut = useMutation({
    mutationFn: createBudget,
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["budgets"] }); onClose(); },
  });
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-2xl border border-gray-200 bg-white p-6 shadow-xl">
        <h2 className="mb-5 text-base font-semibold text-gray-900">New Budget</h2>
        <div className="space-y-4">
          <div><label className="mb-1.5 block text-sm font-medium text-gray-700">Name *</label><input value={form.name} onChange={(e) => f("name", e.target.value)} placeholder="Q3 Marketing Budget" className={inp} /></div>
          <div className="grid grid-cols-2 gap-3">
            <div><label className="mb-1.5 block text-sm font-medium text-gray-700">Total Amount *</label><input value={form.total_amount} onChange={(e) => f("total_amount", e.target.value)} type="number" placeholder="50000" className={inp} /></div>
            <div><label className="mb-1.5 block text-sm font-medium text-gray-700">Currency</label><select value={form.currency} onChange={(e) => f("currency", e.target.value)} className={sel}>{["OMR","AED","SAR","USD"].map((c) => <option key={c}>{c}</option>)}</select></div>
          </div>
          <div><label className="mb-1.5 block text-sm font-medium text-gray-700">Campaign (optional)</label><select value={form.campaign_id} onChange={(e) => f("campaign_id", e.target.value)} className={sel}><option value="">— None —</option>{campaigns.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></div>
          {mut.error && <p className="text-sm text-red-500">{(mut.error as Error).message}</p>}
          <div className="flex gap-3 pt-2">
            <button onClick={onClose} className={`flex-1 ${btnSecondary}`}>Cancel</button>
            <button disabled={!form.name || !form.total_amount || mut.isPending}
              onClick={() => mut.mutate({ name: form.name, total_amount: form.total_amount, currency: form.currency, ...(form.campaign_id ? { campaign_id: form.campaign_id } : {}) })}
              className={`flex-1 ${btnPrimary}`}>{mut.isPending ? "Creating…" : "Create"}</button>
          </div>
        </div>
      </div>
    </div>
  );
}

function AllocateModal({ budget, onClose }: { budget: Budget; onClose: () => void }) {
  const qc = useQueryClient();
  const remaining = parseFloat(budget.total_amount) - parseFloat(budget.allocated_amount);
  const [amount, setAmount] = useState(""); const [cc, setCc] = useState("");
  const mut = useMutation({
    mutationFn: () => allocateBudget(budget.id, amount, cc || undefined),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["budgets"] }); onClose(); },
  });
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-4 backdrop-blur-sm">
      <div className="w-full max-w-sm rounded-2xl border border-gray-200 bg-white p-6 shadow-xl">
        <h2 className="mb-1 text-base font-semibold text-gray-900">Allocate Budget</h2>
        <p className="mb-5 text-sm text-gray-500">Available: {fmt(remaining, budget.currency)}</p>
        <div className="space-y-4">
          <div><label className="mb-1.5 block text-sm font-medium text-gray-700">Amount *</label><input value={amount} onChange={(e) => setAmount(e.target.value)} type="number" placeholder="5000" max={remaining} className={inp} /></div>
          <div><label className="mb-1.5 block text-sm font-medium text-gray-700">Cost Centre (optional)</label><input value={cc} onChange={(e) => setCc(e.target.value)} placeholder="Digital Media" className={inp} /></div>
          {mut.error && <p className="text-sm text-red-500">{(mut.error as Error).message}</p>}
          <div className="flex gap-3 pt-2">
            <button onClick={onClose} className={`flex-1 ${btnSecondary}`}>Cancel</button>
            <button disabled={!amount || mut.isPending} onClick={() => mut.mutate()} className={`flex-1 ${btnPrimary}`}>{mut.isPending ? "…" : "Allocate"}</button>
          </div>
        </div>
      </div>
    </div>
  );
}

function BudgetCard({ b, campaign, onAllocate }: { b: Budget; campaign?: Campaign; onAllocate: () => void }) {
  const qc = useQueryClient();
  const allocPct = pct(b.allocated_amount, b.total_amount);
  const actualPct = pct(b.actual_spend, b.total_amount);
  const over80 = actualPct >= 80;
  const approve = useMutation({ mutationFn: () => approveBudget(b.id), onSuccess: () => qc.invalidateQueries({ queryKey: ["budgets"] }) });
  const s = STATUS_STYLE[b.status] ?? STATUS_STYLE["draft"]!;
  const SIcon = s.icon;
  return (
    <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm hover:border-violet-200 hover:shadow-md transition-all space-y-4">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="truncate text-sm font-semibold text-gray-900">{b.name}</h3>
          {campaign && <p className="mt-0.5 truncate text-xs text-gray-400">{campaign.name}</p>}
        </div>
        <div className={`flex items-center gap-1.5 text-xs font-medium ${s.color}`}>{SIcon && <SIcon size={11} />}{s.label}</div>
      </div>
      <div className="text-2xl font-bold text-gray-900">{fmt(b.total_amount, b.currency)}</div>
      <div className="space-y-1.5">
        <div className="flex justify-between text-xs text-gray-400">
          <span>Allocated</span><span className="font-medium text-gray-700">{fmt(b.allocated_amount, b.currency)} ({allocPct.toFixed(0)}%)</span>
        </div>
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-gray-100">
          <div className="h-full rounded-full bg-violet-500 transition-all" style={{ width: `${allocPct}%` }} />
        </div>
      </div>
      <div className="space-y-1.5">
        <div className="flex justify-between text-xs text-gray-400">
          <span>Actual Spend</span>
          <span className={over80 ? "font-semibold text-amber-600" : "font-medium text-gray-700"}>{fmt(b.actual_spend, b.currency)} ({actualPct.toFixed(0)}%)</span>
        </div>
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-gray-100">
          <div className={`h-full rounded-full transition-all ${over80 ? "bg-amber-400" : "bg-emerald-500"}`} style={{ width: `${actualPct}%` }} />
        </div>
        {over80 && <div className="flex items-center gap-1.5 text-xs text-amber-600"><AlertTriangle size={10} />Spend above 80% threshold</div>}
      </div>
      <div className="flex gap-2">
        {(b.status === "draft" || b.status === "approved") && (
          <button onClick={onAllocate} className="flex-1 rounded-lg bg-violet-50 px-3 py-1.5 text-xs font-medium text-violet-600 hover:bg-violet-100 transition-colors">
            {b.status === "approved" ? "Allocate More" : "Allocate"}
          </button>
        )}
        {b.status === "draft" && (
          <button disabled={approve.isPending} onClick={() => approve.mutate()}
            className="flex-1 rounded-lg border border-gray-200 px-3 py-1.5 text-xs font-medium text-gray-600 hover:bg-gray-50 disabled:opacity-50 transition-colors">
            {approve.isPending ? "…" : "Approve"}
          </button>
        )}
      </div>
    </div>
  );
}

export default function BudgetsPage() {
  const [showCreate, setShowCreate] = useState(false);
  const [allocating, setAllocating] = useState<Budget | null>(null);
  const { data: budgets, isLoading } = useQuery({ queryKey: ["budgets"], queryFn: () => listBudgets() });
  const { data: campaigns } = useQuery({ queryKey: ["campaigns"], queryFn: () => listCampaigns() });
  const campaignMap = Object.fromEntries((campaigns ?? []).map((c) => [c.id, c]));
  const totalBudgeted = budgets?.reduce((s, b) => s + parseFloat(b.total_amount), 0) ?? 0;
  const totalSpent = budgets?.reduce((s, b) => s + parseFloat(b.actual_spend), 0) ?? 0;
  const currency = budgets?.[0]?.currency ?? "OMR";

  return (
    <>
      {showCreate && <CreateModal campaigns={campaigns ?? []} onClose={() => setShowCreate(false)} />}
      {allocating && <AllocateModal budget={allocating} onClose={() => setAllocating(null)} />}
      <div className="space-y-5">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-gray-900">Budgets</h2>
            <p className="mt-0.5 text-sm text-gray-400">{budgets?.length ?? 0} budgets · {fmt(totalBudgeted, currency)} total</p>
          </div>
          <button onClick={() => setShowCreate(true)} className={`flex items-center gap-2 ${btnPrimary}`}><Plus size={14} />New Budget</button>
        </div>

        {budgets && budgets.length > 0 && (
          <div className="grid grid-cols-3 gap-4">
            {[{ label: "Total Budgeted", value: fmt(totalBudgeted, currency), color: "text-gray-900" },
              { label: "Total Spent",    value: fmt(totalSpent, currency),    color: "text-gray-900" },
              { label: "Remaining",      value: fmt(totalBudgeted - totalSpent, currency), color: "text-emerald-600" }]
              .map(({ label, value, color }) => (
                <div key={label} className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
                  <p className="text-xs font-medium uppercase tracking-wider text-gray-400">{label}</p>
                  <p className={`mt-2 text-2xl font-bold ${color}`}>{value}</p>
                </div>
              ))}
          </div>
        )}

        {isLoading && <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{[...Array(3)].map((_, i) => <div key={i} className="h-52 animate-pulse rounded-xl bg-gray-100" />)}</div>}

        {!isLoading && budgets?.length === 0 && (
          <div className="flex flex-col items-center gap-3 rounded-xl border-2 border-dashed border-gray-200 py-24">
            <DollarSign size={28} className="text-gray-300" />
            <p className="text-sm text-gray-400">No budgets yet.</p>
            <button onClick={() => setShowCreate(true)} className={btnPrimary}>Create your first budget</button>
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
