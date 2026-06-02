"use client";

import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { Plus, Search, Megaphone, ChevronRight } from "lucide-react";
import {
  listCampaigns,
  createCampaign,
  transitionCampaign,
  type Campaign,
} from "@/lib/api";

const STATUS_STYLES: Record<Campaign["status"], string> = {
  draft: "bg-slate-700 text-slate-300",
  pending_approval: "bg-amber-500/20 text-amber-300",
  approved: "bg-violet-500/20 text-violet-300",
  live: "bg-emerald-500/20 text-emerald-300",
  completed: "bg-slate-600 text-slate-400",
};

function CreateModal({ onClose }: { onClose: () => void }) {
  const qc = useQueryClient();
  const [form, setForm] = useState({
    name: "",
    objective: "",
    budget_total: "",
  });
  const mut = useMutation({
    mutationFn: createCampaign,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["campaigns"] });
      onClose();
    },
  });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
      <div className="w-full max-w-md rounded-xl border border-slate-700 bg-slate-900 p-6 shadow-2xl">
        <h2 className="mb-5 text-base font-semibold text-white">
          New Campaign
        </h2>
        <div className="space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-400">
              Name *
            </label>
            <input
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="Q3 Brand Awareness"
              className="w-full rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-violet-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-400">
              Objective
            </label>
            <textarea
              value={form.objective}
              onChange={(e) => setForm({ ...form, objective: e.target.value })}
              rows={2}
              placeholder="Increase brand awareness in GCC market"
              className="w-full rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-violet-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-400">
              Budget (OMR)
            </label>
            <input
              value={form.budget_total}
              onChange={(e) => setForm({ ...form, budget_total: e.target.value })}
              type="number"
              placeholder="10000"
              className="w-full rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-violet-500 focus:outline-none"
            />
          </div>

          {mut.error && (
            <p className="text-sm text-rose-400">
              {mut.error instanceof Error ? mut.error.message : "Failed"}
            </p>
          )}

          <div className="flex gap-3 pt-2">
            <button
              onClick={onClose}
              className="flex-1 rounded-lg border border-slate-700 px-4 py-2 text-sm text-slate-300 hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              disabled={!form.name || mut.isPending}
              onClick={() =>
                mut.mutate({
                  name: form.name,
                  ...(form.objective ? { objective: form.objective } : {}),
                  ...(form.budget_total ? { budget_total: form.budget_total } : {}),
                })
              }
              className="flex-1 rounded-lg bg-violet-600 px-4 py-2 text-sm font-semibold text-white hover:bg-violet-500 disabled:opacity-50"
            >
              {mut.isPending ? "Creating…" : "Create"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function CampaignCard({ c }: { c: Campaign }) {
  const qc = useQueryClient();
  const transition = useMutation({
    mutationFn: ({ id, status }: { id: string; status: Campaign["status"] }) =>
      transitionCampaign(id, status),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["campaigns"] }),
  });

  const nextAction: { label: string; status: Campaign["status"] } | null =
    c.status === "draft"
      ? { label: "Submit for approval", status: "pending_approval" }
      : c.status === "approved"
        ? { label: "Go live", status: "live" }
        : c.status === "live"
          ? { label: "Mark completed", status: "completed" }
          : null;

  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900 p-5 transition-colors hover:border-slate-700">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <Link href={`/campaigns/${c.id}`}>
            <h3 className="truncate text-sm font-semibold text-white hover:text-violet-300">
              {c.name}
            </h3>
          </Link>
          {c.objective && (
            <p className="mt-1 line-clamp-2 text-xs text-slate-400">
              {c.objective}
            </p>
          )}
        </div>
        <span
          className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium capitalize ${STATUS_STYLES[c.status]}`}
        >
          {c.status.replace("_", " ")}
        </span>
      </div>

      <div className="mt-4 flex items-center justify-between">
        <div className="flex gap-4 text-xs text-slate-500">
          {c.budget_total && (
            <span>OMR {Number(c.budget_total).toLocaleString()}</span>
          )}
          <span>{new Date(c.created_at).toLocaleDateString()}</span>
        </div>

        <div className="flex items-center gap-2">
          {nextAction && (
            <button
              disabled={transition.isPending}
              onClick={() =>
                transition.mutate({ id: c.id, status: nextAction.status })
              }
              className="rounded-lg bg-violet-600/20 px-2.5 py-1 text-xs font-medium text-violet-300 hover:bg-violet-600/40 disabled:opacity-50"
            >
              {nextAction.label}
            </button>
          )}
          <Link href={`/campaigns/${c.id}`}>
            <ChevronRight size={14} className="text-slate-500 hover:text-white" />
          </Link>
        </div>
      </div>
    </div>
  );
}

export default function CampaignsPage() {
  const [showCreate, setShowCreate] = useState(false);
  const [search, setSearch] = useState("");

  const { data: campaigns, isLoading } = useQuery({
    queryKey: ["campaigns"],
    queryFn: listCampaigns,
  });

  const filtered = campaigns?.filter((c) =>
    c.name.toLowerCase().includes(search.toLowerCase()),
  );

  const counts = {
    all: campaigns?.length ?? 0,
    live: campaigns?.filter((c) => c.status === "live").length ?? 0,
    pending: campaigns?.filter((c) => c.status === "pending_approval").length ?? 0,
  };

  return (
    <>
      {showCreate && <CreateModal onClose={() => setShowCreate(false)} />}

      <div className="space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold text-white">Campaigns</h2>
            <p className="mt-0.5 text-sm text-slate-400">
              {counts.all} total · {counts.live} live · {counts.pending} pending
            </p>
          </div>
          <button
            onClick={() => setShowCreate(true)}
            className="flex items-center gap-2 rounded-lg bg-violet-600 px-3 py-2 text-sm font-semibold text-white hover:bg-violet-500"
          >
            <Plus size={15} />
            New Campaign
          </button>
        </div>

        {/* Search */}
        <div className="relative">
          <Search
            size={14}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500"
          />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search campaigns…"
            className="w-full rounded-lg border border-slate-800 bg-slate-900 py-2 pl-9 pr-4 text-sm text-white placeholder-slate-500 focus:border-violet-500 focus:outline-none"
          />
        </div>

        {/* List */}
        {isLoading && (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {[...Array(6)].map((_, i) => (
              <div
                key={i}
                className="h-28 animate-pulse rounded-xl bg-slate-800"
              />
            ))}
          </div>
        )}

        {!isLoading && filtered?.length === 0 && (
          <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-slate-800 py-20">
            <Megaphone size={32} className="text-slate-700" />
            <p className="text-sm text-slate-500">
              {search ? "No campaigns match your search." : "No campaigns yet."}
            </p>
            {!search && (
              <button
                onClick={() => setShowCreate(true)}
                className="mt-1 rounded-lg bg-violet-600 px-4 py-2 text-sm font-semibold text-white hover:bg-violet-500"
              >
                Create your first campaign
              </button>
            )}
          </div>
        )}

        {filtered && filtered.length > 0 && (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {filtered.map((c) => (
              <CampaignCard key={c.id} c={c} />
            ))}
          </div>
        )}
      </div>
    </>
  );
}
