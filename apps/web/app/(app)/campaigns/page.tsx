"use client";

import { Suspense, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { Plus, Search, Megaphone, ChevronRight, X } from "lucide-react";
import { listCampaigns, createCampaign, transitionCampaign, listSpaces, type Campaign } from "@/lib/api";

const STATUS: Record<Campaign["status"], string> = {
  draft:            "bg-gray-100 text-gray-600",
  pending_approval: "bg-amber-100 text-amber-700",
  approved:         "bg-violet-100 text-violet-700",
  live:             "bg-emerald-100 text-emerald-700",
  completed:        "bg-gray-100 text-gray-500",
};

// ── Input / button helpers ────────────────────────────────────────────
const inp = "w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 placeholder-gray-400 shadow-sm focus:border-violet-500 focus:outline-none focus:ring-2 focus:ring-violet-500/20";
const btnPrimary = "rounded-lg bg-violet-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-violet-700 disabled:opacity-50 transition-colors";
const btnSecondary = "rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors";

// ── Create modal ──────────────────────────────────────────────────────

function CreateModal({ onClose }: { onClose: () => void }) {
  const qc = useQueryClient();
  const [form, setForm] = useState({ name: "", objective: "", budget_total: "", space_id: "" });
  const { data: spaces } = useQuery({ queryKey: ["spaces"], queryFn: listSpaces });
  const mut = useMutation({
    mutationFn: createCampaign,
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["campaigns"] }); onClose(); },
  });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-2xl border border-gray-200 bg-white p-6 shadow-xl">
        <h2 className="mb-5 text-base font-semibold text-gray-900">New Campaign</h2>
        <div className="space-y-4">
          <div>
            <label className="mb-1.5 block text-sm font-medium text-gray-700">Name *</label>
            <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Q3 Brand Awareness" className={inp} />
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-medium text-gray-700">Objective</label>
            <textarea value={form.objective} onChange={(e) => setForm({ ...form, objective: e.target.value })}
              rows={2} placeholder="Increase brand awareness in GCC market"
              className={`${inp} resize-none`} />
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-medium text-gray-700">Budget (OMR)</label>
            <input value={form.budget_total} onChange={(e) => setForm({ ...form, budget_total: e.target.value })}
              type="number" placeholder="10000" className={inp} />
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-medium text-gray-700">Space (optional)</label>
            <select value={form.space_id} onChange={(e) => setForm({ ...form, space_id: e.target.value })}
              className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-violet-500 focus:outline-none">
              <option value="">— Org-level (no space) —</option>
              {spaces?.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </div>
          {mut.error && <p className="text-sm text-red-500">{(mut.error as Error).message}</p>}
          <div className="flex gap-3 pt-2">
            <button onClick={onClose} className={`flex-1 ${btnSecondary}`}>Cancel</button>
            <button disabled={!form.name || mut.isPending}
              onClick={() => mut.mutate({ name: form.name, ...(form.objective ? { objective: form.objective } : {}), ...(form.budget_total ? { budget_total: form.budget_total } : {}), ...(form.space_id ? { space_id: form.space_id } : {}) })}
              className={`flex-1 ${btnPrimary}`}>{mut.isPending ? "Creating…" : "Create"}</button>
          </div>
        </div>
      </div>
    </div>
  );
}

// ── Campaign card ─────────────────────────────────────────────────────

function CampaignCard({ c }: { c: Campaign }) {
  const qc = useQueryClient();
  const transition = useMutation({
    mutationFn: ({ id, status }: { id: string; status: Campaign["status"] }) => transitionCampaign(id, status),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["campaigns"] }),
  });

  const next: { label: string; status: Campaign["status"] } | null =
    c.status === "draft" ? { label: "Submit for approval", status: "pending_approval" } :
    c.status === "approved" ? { label: "Go live", status: "live" } :
    c.status === "live" ? { label: "Mark completed", status: "completed" } : null;

  return (
    <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm hover:border-violet-200 hover:shadow-md transition-all">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <Link href={`/campaigns/${c.id}`}>
            <h3 className="truncate text-sm font-semibold text-gray-900 hover:text-violet-600">{c.name}</h3>
          </Link>
          {c.objective && <p className="mt-1 line-clamp-2 text-xs text-gray-500">{c.objective}</p>}
        </div>
        <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium capitalize ${STATUS[c.status]}`}>
          {c.status.replace("_", " ")}
        </span>
      </div>

      <div className="mt-4 flex items-center justify-between">
        <div className="flex gap-3 text-xs text-gray-400">
          {c.budget_total && <span>OMR {Number(c.budget_total).toLocaleString()}</span>}
          <span>{new Date(c.created_at).toLocaleDateString()}</span>
        </div>
        <div className="flex items-center gap-2">
          {next && (
            <button disabled={transition.isPending} onClick={() => transition.mutate({ id: c.id, status: next.status })}
              className="rounded-lg bg-violet-50 px-2.5 py-1 text-xs font-medium text-violet-600 hover:bg-violet-100 disabled:opacity-50 transition-colors">
              {next.label}
            </button>
          )}
          <Link href={`/campaigns/${c.id}`}>
            <ChevronRight size={14} className="text-gray-300 hover:text-gray-600" />
          </Link>
        </div>
      </div>
    </div>
  );
}

// ── Page ──────────────────────────────────────────────────────────────

const STATUS_LABEL: Record<string, string> = {
  draft: "Draft",
  pending_approval: "Pending Approval",
  approved: "Approved",
  live: "Live",
  completed: "Completed",
};

function CampaignsInner() {
  const params = useSearchParams();
  const statusFilter = params.get("status"); // drill-down from dashboard KPI cards
  const [showCreate, setShowCreate] = useState(false);
  const [search, setSearch] = useState("");
  const { data: campaigns, isLoading } = useQuery({ queryKey: ["campaigns"], queryFn: () => listCampaigns() });
  const filtered = campaigns?.filter(
    (c) =>
      c.name.toLowerCase().includes(search.toLowerCase()) &&
      (!statusFilter || c.status === statusFilter),
  );

  return (
    <>
      {showCreate && <CreateModal onClose={() => setShowCreate(false)} />}
      <div className="space-y-5">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-gray-900">Campaigns</h2>
            <p className="mt-0.5 text-sm text-gray-400">
              {campaigns?.length ?? 0} total · {campaigns?.filter((c) => c.status === "live").length ?? 0} live
            </p>
          </div>
          <button onClick={() => setShowCreate(true)} className={`flex items-center gap-2 ${btnPrimary}`}>
            <Plus size={14} />New Campaign
          </button>
        </div>

        {statusFilter && (
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-violet-50 px-3 py-1 text-xs font-medium text-violet-700">
              Filtered: {STATUS_LABEL[statusFilter] ?? statusFilter}
              <Link href="/campaigns" className="rounded-full p-0.5 hover:bg-violet-100">
                <X size={11} />
              </Link>
            </span>
          </div>
        )}

        <div className="relative">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search campaigns…"
            className="w-full rounded-lg border border-gray-300 bg-white py-2 pl-9 pr-4 text-sm text-gray-900 placeholder-gray-400 shadow-sm focus:border-violet-500 focus:outline-none focus:ring-2 focus:ring-violet-500/20" />
        </div>

        {isLoading && (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {[...Array(6)].map((_, i) => <div key={i} className="h-28 animate-pulse rounded-xl bg-gray-100" />)}
          </div>
        )}

        {!isLoading && filtered?.length === 0 && (
          <div className="flex flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed border-gray-200 py-20">
            <Megaphone size={28} className="text-gray-300" />
            <p className="text-sm text-gray-400">{search ? "No campaigns match." : "No campaigns yet."}</p>
            {!search && <button onClick={() => setShowCreate(true)} className={btnPrimary}>Create your first campaign</button>}
          </div>
        )}

        {filtered && filtered.length > 0 && (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {filtered.map((c) => <CampaignCard key={c.id} c={c} />)}
          </div>
        )}
      </div>
    </>
  );
}

export default function CampaignsPage() {
  // useSearchParams must sit under a Suspense boundary in the App Router.
  return (
    <Suspense fallback={<div className="h-40 animate-pulse rounded-xl bg-gray-100" />}>
      <CampaignsInner />
    </Suspense>
  );
}
