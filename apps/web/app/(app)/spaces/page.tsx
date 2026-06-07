"use client";

import { useState } from "react";
import Link from "next/link";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Boxes, Plus, X, Lock, Globe, Users, ArrowRight, Wallet, Check,
} from "lucide-react";
import {
  listSpaces, createSpace, getBudgetOverview, joinSpace,
  type Space, type SpaceVisibility,
} from "@/lib/api";

const inp = "w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 placeholder-gray-400 shadow-sm focus:border-violet-500 focus:outline-none focus:ring-2 focus:ring-violet-500/20";

function util(pct: number): string {
  if (pct > 80) return "bg-red-500";
  if (pct >= 60) return "bg-amber-400";
  return "bg-emerald-500";
}
function money(n: string | number, c = "OMR") { return `${c} ${Number(n).toLocaleString()}`; }

// ── Create modal ──────────────────────────────────────────────────────

function CreateModal({ onClose }: { onClose: () => void }) {
  const qc = useQueryClient();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [visibility, setVisibility] = useState<SpaceVisibility>("private");
  const mut = useMutation({
    mutationFn: () => createSpace({ name, ...(description ? { description } : {}), visibility }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["spaces"] }); onClose(); },
  });
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-4 backdrop-blur-sm" onClick={onClose}>
      <div className="w-full max-w-md rounded-2xl border border-gray-200 bg-white p-6 shadow-xl" onClick={(e) => e.stopPropagation()}>
        <div className="mb-5 flex items-center justify-between">
          <h2 className="text-base font-semibold text-gray-900">New space</h2>
          <button onClick={onClose} className="rounded p-1 text-gray-400 hover:bg-gray-100"><X size={15} /></button>
        </div>
        <div className="space-y-4">
          <div>
            <label className="mb-1.5 block text-sm font-medium text-gray-700">Name *</label>
            <input value={name} onChange={(e) => setName(e.target.value)} autoFocus placeholder="GCC Paid Media" className={inp} />
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-medium text-gray-700">Description</label>
            <input value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Q3 paid media & content" className={inp} />
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-medium text-gray-700">Visibility</label>
            <div className="flex gap-2">
              {(["private", "public"] as SpaceVisibility[]).map((v) => (
                <button key={v} onClick={() => setVisibility(v)}
                  className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-sm font-medium capitalize transition-colors ${
                    visibility === v ? "border-violet-300 bg-violet-50 text-violet-700" : "border-gray-200 bg-white text-gray-600 hover:bg-gray-50"
                  }`}>
                  {v === "private" ? <Lock size={13} /> : <Globe size={13} />} {v}
                </button>
              ))}
            </div>
          </div>
          {mut.error && <p className="text-sm text-red-500">{(mut.error as Error).message}</p>}
          <div className="flex gap-3 pt-1">
            <button onClick={onClose} className="flex-1 rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50">Cancel</button>
            <button disabled={!name || mut.isPending} onClick={() => mut.mutate()}
              className="flex-1 rounded-lg bg-violet-600 px-4 py-2 text-sm font-semibold text-white hover:bg-violet-700 disabled:opacity-50">
              {mut.isPending ? "Creating…" : "Create"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function SpaceCard({ s }: { s: Space }) {
  const qc = useQueryClient();
  const join = useMutation({
    mutationFn: () => joinSpace(s.id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["spaces"] }),
  });
  return (
    <div className="group rounded-xl border border-gray-200 bg-white p-5 shadow-sm transition-all hover:border-violet-200 hover:shadow-md">
      <div className="flex items-start justify-between">
        <Link href={`/spaces/${s.id}`} className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-violet-100 text-violet-600"><Boxes size={17} /></span>
          <div>
            <p className="text-sm font-semibold text-gray-900 group-hover:text-violet-600">{s.name}</p>
            <p className="flex items-center gap-1 text-xs text-gray-400 capitalize">
              {s.visibility === "private" ? <Lock size={9} /> : <Globe size={9} />} {s.visibility}
            </p>
          </div>
        </Link>
        <Link href={`/spaces/${s.id}`}><ArrowRight size={15} className="text-gray-300 group-hover:text-violet-400" /></Link>
      </div>
      {s.description && (
        <Link href={`/spaces/${s.id}`} className="mt-3 block line-clamp-2 text-xs text-gray-500">{s.description}</Link>
      )}
      <div className="mt-3 flex items-center justify-between">
        <p className="flex items-center gap-1 text-xs text-gray-400"><Users size={11} /> {s.member_count} member{s.member_count === 1 ? "" : "s"}</p>
        {s.is_member ? (
          <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-600">
            <Check size={12} /> Joined
          </span>
        ) : (
          <button onClick={() => join.mutate()} disabled={join.isPending}
            className="inline-flex items-center gap-1 rounded-lg bg-violet-600 px-2.5 py-1 text-xs font-semibold text-white transition-colors hover:bg-violet-700 disabled:opacity-50">
            {join.isPending ? "Joining…" : "Join"}
          </button>
        )}
      </div>
      {join.isError && <p className="mt-1.5 text-xs text-red-500">{(join.error as Error).message}</p>}
    </div>
  );
}

export default function SpacesPage() {
  const [createOpen, setCreateOpen] = useState(false);
  const { data: spaces, isLoading } = useQuery({ queryKey: ["spaces"], queryFn: listSpaces });
  const { data: overview } = useQuery({ queryKey: ["budget-overview"], queryFn: getBudgetOverview });

  const orgTotal = Number(overview?.org_total ?? 0);
  const orgSpent = Number(overview?.org_spent ?? 0);
  const orgPct = orgTotal ? Math.min(100, (orgSpent / orgTotal) * 100) : 0;

  return (
    <div className="space-y-5">
      {createOpen && <CreateModal onClose={() => setCreateOpen(false)} />}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-base font-semibold text-gray-900">Spaces</h2>
          <p className="mt-0.5 text-sm text-gray-400">Workspaces with their own team, budget, campaigns, and media plans.</p>
        </div>
        <button onClick={() => setCreateOpen(true)} className="inline-flex items-center gap-2 rounded-lg bg-violet-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-violet-700">
          <Plus size={14} /> New space
        </button>
      </div>

      {/* Budget overview */}
      {overview && overview.spaces.length > 0 && (
        <div className="rounded-xl border border-gray-200 bg-white shadow-sm">
          <div className="flex items-center gap-2 border-b border-gray-100 px-5 py-3.5">
            <Wallet size={14} className="text-gray-400" />
            <h3 className="text-sm font-semibold text-gray-800">Budget overview</h3>
          </div>
          <div className="grid grid-cols-1 gap-4 p-5 sm:grid-cols-3">
            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-gray-400">Org total</p>
              <p className="mt-1 text-lg font-bold text-gray-900">{money(overview.org_total)}</p>
            </div>
            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-gray-400">Allocated</p>
              <p className="mt-1 text-lg font-bold text-gray-900">{money(overview.org_allocated)}</p>
            </div>
            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-gray-400">Spent</p>
              <p className="mt-1 text-lg font-bold text-gray-900">{money(overview.org_spent)}</p>
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-gray-100">
                <div className={`h-full rounded-full ${util(orgPct)}`} style={{ width: `${orgPct}%` }} />
              </div>
            </div>
          </div>
          {/* Per-space utilization */}
          <div className="border-t border-gray-50 px-5 py-3 space-y-2">
            {overview.spaces.map((sp) => {
              const pct = sp.utilization_pct;
              return (
                <Link key={sp.space_id} href={`/spaces/${sp.space_id}`} className="block">
                  <div className="flex items-center gap-3 text-xs">
                    <span className="w-40 truncate text-gray-600">{sp.name}</span>
                    <div className="h-2 flex-1 overflow-hidden rounded-full bg-gray-100">
                      <div className={`h-full rounded-full ${util(pct)}`} style={{ width: `${Math.min(100, pct)}%` }} />
                    </div>
                    <span className="w-28 text-right text-gray-400">{money(sp.spent_amount)} / {money(sp.total_amount)}</span>
                  </div>
                </Link>
              );
            })}
          </div>
        </div>
      )}

      {/* Spaces grid */}
      {isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{[...Array(3)].map((_, i) => <div key={i} className="h-32 animate-pulse rounded-xl bg-gray-100" />)}</div>
      ) : !spaces?.length ? (
        <div className="flex flex-col items-center gap-3 rounded-xl border-2 border-dashed border-gray-200 py-24">
          <Boxes size={28} className="text-gray-300" />
          <p className="text-sm text-gray-400">No spaces yet.</p>
          <button onClick={() => setCreateOpen(true)} className="rounded-lg bg-violet-600 px-4 py-2 text-sm font-semibold text-white hover:bg-violet-700">Create your first space</button>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {spaces.map((s) => <SpaceCard key={s.id} s={s} />)}
        </div>
      )}
    </div>
  );
}
