"use client";

import { useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft, Lock, Globe, Users, Wallet, Plus, X, Boxes, Megaphone, Calendar, ArrowRight,
} from "lucide-react";
import {
  getSpace, listSpaceMembers, getSpaceBudget, listAllocations,
  createSpaceBudget, createAllocation, listCampaigns, listMediaPlans,
  type SpaceMember, type BudgetAllocation,
} from "@/lib/api";

const inp = "w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 placeholder-gray-400 shadow-sm focus:border-violet-500 focus:outline-none focus:ring-2 focus:ring-violet-500/20";
const money = (n: string | number, c = "OMR") => `${c} ${Number(n).toLocaleString()}`;

const ROLE_BADGE: Record<string, string> = {
  lead: "bg-violet-100 text-violet-700", manager: "bg-emerald-100 text-emerald-700",
  contributor: "bg-sky-100 text-sky-700", viewer: "bg-gray-100 text-gray-600",
};

function initials(name: string | null, id: string): string {
  if (name) return name.split(" ").map((w) => w[0]).join("").slice(0, 2).toUpperCase();
  return id.slice(0, 2).toUpperCase();
}

// ── Member card ───────────────────────────────────────────────────────

function MemberCard({ m }: { m: SpaceMember }) {
  return (
    <div className="flex items-center gap-3 rounded-xl border border-gray-200 bg-white p-3 shadow-sm">
      <span className="flex h-9 w-9 items-center justify-center rounded-full bg-violet-100 text-xs font-bold text-violet-600">
        {initials(m.display_name, m.user_id)}
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-gray-900">{m.display_name ?? `${m.user_id.slice(0, 8)}…`}</p>
        <span className={`mt-0.5 inline-block rounded-full px-1.5 py-0.5 text-[10px] font-medium capitalize ${ROLE_BADGE[m.role] ?? "bg-gray-100 text-gray-600"}`}>{m.role}</span>
      </div>
    </div>
  );
}

// ── Create-budget modal ───────────────────────────────────────────────

function CreateBudgetModal({ spaceId, onClose }: { spaceId: string; onClose: () => void }) {
  const qc = useQueryClient();
  const [total, setTotal] = useState("");
  const [period, setPeriod] = useState<"quarterly" | "annual" | "custom">("quarterly");
  const mut = useMutation({
    mutationFn: () => createSpaceBudget(spaceId, { period, total_amount: total, currency: "OMR" }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["space-budget", spaceId] }); onClose(); },
  });
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-4 backdrop-blur-sm" onClick={onClose}>
      <div className="w-full max-w-sm rounded-2xl border border-gray-200 bg-white p-6 shadow-xl" onClick={(e) => e.stopPropagation()}>
        <div className="mb-5 flex items-center justify-between">
          <h2 className="text-base font-semibold text-gray-900">Set space budget</h2>
          <button onClick={onClose} className="rounded p-1 text-gray-400 hover:bg-gray-100"><X size={15} /></button>
        </div>
        <div className="space-y-4">
          <div>
            <label className="mb-1.5 block text-sm font-medium text-gray-700">Total (OMR) *</label>
            <input value={total} onChange={(e) => setTotal(e.target.value)} type="number" placeholder="100000" className={inp} />
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-medium text-gray-700">Period</label>
            <div className="flex gap-2">
              {(["quarterly", "annual", "custom"] as const).map((p) => (
                <button key={p} onClick={() => setPeriod(p)}
                  className={`flex-1 rounded-lg border px-2 py-2 text-xs font-medium capitalize ${period === p ? "border-violet-300 bg-violet-50 text-violet-700" : "border-gray-200 text-gray-600 hover:bg-gray-50"}`}>{p}</button>
              ))}
            </div>
          </div>
          {mut.error && <p className="text-sm text-red-500">{(mut.error as Error).message}</p>}
          <button disabled={!total || mut.isPending} onClick={() => mut.mutate()}
            className="w-full rounded-lg bg-violet-600 px-4 py-2 text-sm font-semibold text-white hover:bg-violet-700 disabled:opacity-50">
            {mut.isPending ? "Saving…" : "Set budget"}
          </button>
        </div>
      </div>
    </div>
  );
}

// ── Add-allocation modal ──────────────────────────────────────────────

function AddAllocationModal({ spaceId, remaining, onClose }: { spaceId: string; remaining: number; onClose: () => void }) {
  const qc = useQueryClient();
  const [category, setCategory] = useState("paid_media");
  const [amount, setAmount] = useState("");
  const mut = useMutation({
    mutationFn: () => createAllocation(spaceId, { category, allocated_amount: amount }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["space-allocations", spaceId] });
      qc.invalidateQueries({ queryKey: ["space-budget", spaceId] });
      onClose();
    },
  });
  const over = Number(amount) > remaining;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-4 backdrop-blur-sm" onClick={onClose}>
      <div className="w-full max-w-sm rounded-2xl border border-gray-200 bg-white p-6 shadow-xl" onClick={(e) => e.stopPropagation()}>
        <div className="mb-1 flex items-center justify-between">
          <h2 className="text-base font-semibold text-gray-900">Allocate budget</h2>
          <button onClick={onClose} className="rounded p-1 text-gray-400 hover:bg-gray-100"><X size={15} /></button>
        </div>
        <p className="mb-5 text-sm text-gray-500">Remaining: <strong className="text-gray-800">{money(remaining)}</strong></p>
        <div className="space-y-4">
          <div>
            <label className="mb-1.5 block text-sm font-medium text-gray-700">Category</label>
            <select value={category} onChange={(e) => setCategory(e.target.value)} className={inp}>
              {["paid_media", "content", "influencer", "creative", "events", "other"].map((c) => <option key={c} value={c}>{c.replace(/_/g, " ")}</option>)}
            </select>
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-medium text-gray-700">Amount (OMR) *</label>
            <input value={amount} onChange={(e) => setAmount(e.target.value)} type="number" placeholder="20000" className={inp} />
            {over && <p className="mt-1 text-xs text-amber-600">Exceeds remaining — the server will reject this.</p>}
          </div>
          {mut.error && <p className="text-sm text-red-500">{(mut.error as Error).message}</p>}
          <button disabled={!amount || mut.isPending} onClick={() => mut.mutate()}
            className="w-full rounded-lg bg-violet-600 px-4 py-2 text-sm font-semibold text-white hover:bg-violet-700 disabled:opacity-50">
            {mut.isPending ? "Allocating…" : "Allocate"}
          </button>
        </div>
      </div>
    </div>
  );
}

// ── Page ──────────────────────────────────────────────────────────────

export default function SpaceDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [budgetOpen, setBudgetOpen] = useState(false);
  const [allocOpen, setAllocOpen] = useState(false);

  const { data: space, isLoading, error } = useQuery({ queryKey: ["space", id], queryFn: () => getSpace(id) });
  const { data: members } = useQuery({ queryKey: ["space-members", id], queryFn: () => listSpaceMembers(id) });
  const { data: budget } = useQuery({ queryKey: ["space-budget", id], queryFn: () => getSpaceBudget(id) });
  const { data: allocations } = useQuery({ queryKey: ["space-allocations", id], queryFn: () => listAllocations(id) });
  const { data: campaigns } = useQuery({ queryKey: ["campaigns", "space", id], queryFn: () => listCampaigns({ space_id: id }) });
  const { data: plans } = useQuery({ queryKey: ["media-plans", "space", id], queryFn: () => listMediaPlans({ space_id: id }) });

  if (isLoading) return <div className="space-y-4"><div className="h-20 animate-pulse rounded-xl bg-gray-100" /><div className="h-48 animate-pulse rounded-xl bg-gray-100" /></div>;
  if (error || !space) {
    return (
      <div className="flex flex-col items-center gap-3 rounded-xl border border-gray-200 bg-white py-20 shadow-sm">
        <p className="text-sm text-gray-500">Space not found.</p>
        <Link href="/spaces" className="text-sm font-medium text-violet-600 hover:underline">Back to Spaces</Link>
      </div>
    );
  }

  const total = Number(budget?.total_amount ?? 0);
  const allocated = Number(budget?.allocated_amount ?? 0);
  const remaining = total - allocated;
  const allocPct = total ? Math.min(100, (allocated / total) * 100) : 0;

  return (
    <div className="space-y-5">
      {budgetOpen && <CreateBudgetModal spaceId={id} onClose={() => setBudgetOpen(false)} />}
      {allocOpen && budget && <AddAllocationModal spaceId={id} remaining={remaining} onClose={() => setAllocOpen(false)} />}

      {/* Header */}
      <div>
        <Link href="/spaces" className="mb-2 inline-flex items-center gap-1.5 text-xs font-medium text-gray-400 hover:text-gray-700">
          <ArrowLeft size={12} /> Back to Spaces
        </Link>
        <div className="flex items-center gap-3">
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-violet-100 text-violet-600"><Boxes size={18} /></span>
          <h1 className="text-xl font-bold text-gray-900">{space.name}</h1>
          <span className="inline-flex items-center gap-1 rounded-full bg-gray-100 px-2 py-0.5 text-xs capitalize text-gray-500">
            {space.visibility === "private" ? <Lock size={9} /> : <Globe size={9} />} {space.visibility}
          </span>
        </div>
        {space.description && <p className="mt-1 text-sm text-gray-400">{space.description}</p>}
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        {/* Budget — 2/3 */}
        <div className="space-y-5 lg:col-span-2">
          <div className="rounded-xl border border-gray-200 bg-white shadow-sm">
            <div className="flex items-center justify-between border-b border-gray-100 px-5 py-3.5">
              <div className="flex items-center gap-2"><Wallet size={14} className="text-gray-400" /><h2 className="text-sm font-semibold text-gray-800">Budget</h2></div>
              {budget && allocPct < 100 && (
                <button onClick={() => setAllocOpen(true)} className="inline-flex items-center gap-1 rounded-lg bg-violet-50 px-2.5 py-1 text-xs font-medium text-violet-600 hover:bg-violet-100"><Plus size={11} /> Allocate</button>
              )}
            </div>
            <div className="p-5">
              {!budget ? (
                <div className="flex flex-col items-center gap-3 py-8">
                  <p className="text-sm text-gray-400">No budget set for this space yet.</p>
                  <button onClick={() => setBudgetOpen(true)} className="rounded-lg bg-violet-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-violet-700">Set budget</button>
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-3 gap-4">
                    {[["Total", total], ["Allocated", allocated], ["Remaining", remaining]].map(([label, val]) => (
                      <div key={label as string}>
                        <p className="text-xs font-medium uppercase tracking-wider text-gray-400">{label as string}</p>
                        <p className={`mt-1 text-base font-bold ${label === "Remaining" && (val as number) < 0 ? "text-red-600" : "text-gray-900"}`}>{money(val as number, budget.currency)}</p>
                      </div>
                    ))}
                  </div>
                  <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-gray-100">
                    <div className={`h-full rounded-full ${allocPct >= 90 ? "bg-amber-400" : "bg-violet-500"}`} style={{ width: `${allocPct}%` }} />
                  </div>
                  <p className="mt-1.5 text-xs text-gray-400">{allocPct.toFixed(0)}% allocated · {space.member_count ?? "—"} members</p>

                  {/* Allocations */}
                  <div className="mt-5 space-y-2">
                    {allocations?.length ? allocations.map((a: BudgetAllocation) => (
                      <div key={a.id} className="flex items-center justify-between rounded-lg border border-gray-100 bg-gray-50 px-3 py-2">
                        <span className="text-sm font-medium capitalize text-gray-700">{a.category.replace(/_/g, " ")}</span>
                        <span className="text-sm font-semibold text-violet-600">{money(a.allocated_amount, budget.currency)}</span>
                      </div>
                    )) : <p className="text-center text-sm text-gray-400 py-2">No category allocations yet.</p>}
                  </div>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Members — 1/3 */}
        <div className="rounded-xl border border-gray-200 bg-white shadow-sm">
          <div className="flex items-center gap-2 border-b border-gray-100 px-5 py-3.5">
            <Users size={14} className="text-gray-400" />
            <h2 className="text-sm font-semibold text-gray-800">Members</h2>
            <span className="ml-auto text-xs text-gray-400">{members?.length ?? 0}</span>
          </div>
          <div className="space-y-2 p-4">
            {!members?.length ? <p className="py-4 text-center text-sm text-gray-400">No members.</p> :
              members.map((m) => <MemberCard key={m.user_id} m={m} />)}
          </div>
        </div>
      </div>

      {/* Campaigns & media plans in this space */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="rounded-xl border border-gray-200 bg-white shadow-sm">
          <div className="flex items-center gap-2 border-b border-gray-100 px-5 py-3.5">
            <Megaphone size={14} className="text-gray-400" />
            <h2 className="text-sm font-semibold text-gray-800">Campaigns</h2>
            <span className="ml-auto text-xs text-gray-400">{campaigns?.length ?? 0}</span>
          </div>
          <div className="divide-y divide-gray-50">
            {!campaigns?.length ? <p className="px-5 py-6 text-center text-sm text-gray-400">No campaigns in this space yet.</p> :
              campaigns.map((c) => (
                <Link key={c.id} href={`/campaigns/${c.id}`} className="flex items-center justify-between px-5 py-3 hover:bg-gray-50">
                  <span className="truncate text-sm font-medium text-gray-900">{c.name}</span>
                  <span className="flex items-center gap-2">
                    <span className="rounded-full bg-gray-100 px-2 py-0.5 text-xs capitalize text-gray-600">{c.status.replace("_", " ")}</span>
                    <ArrowRight size={13} className="text-gray-300" />
                  </span>
                </Link>
              ))}
          </div>
        </div>

        <div className="rounded-xl border border-gray-200 bg-white shadow-sm">
          <div className="flex items-center gap-2 border-b border-gray-100 px-5 py-3.5">
            <Calendar size={14} className="text-gray-400" />
            <h2 className="text-sm font-semibold text-gray-800">Media Plans</h2>
            <span className="ml-auto text-xs text-gray-400">{plans?.length ?? 0}</span>
          </div>
          <div className="divide-y divide-gray-50">
            {!plans?.length ? <p className="px-5 py-6 text-center text-sm text-gray-400">No media plans in this space yet.</p> :
              plans.map((p) => (
                <Link key={p.id} href={`/media-plans/${p.id}`} className="flex items-center justify-between px-5 py-3 hover:bg-gray-50">
                  <span className="truncate text-sm font-medium text-gray-900">{p.title}</span>
                  <span className="flex items-center gap-2">
                    <span className="rounded-full bg-gray-100 px-2 py-0.5 text-xs capitalize text-gray-600">{p.status}</span>
                    <ArrowRight size={13} className="text-gray-300" />
                  </span>
                </Link>
              ))}
          </div>
        </div>
      </div>
    </div>
  );
}
