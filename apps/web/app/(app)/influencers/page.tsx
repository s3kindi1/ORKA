"use client";

import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Search, Users, Play } from "lucide-react";
import { listInfluencers, getToken, type Influencer } from "@/lib/api";

async function createInfluencer(body: {
  handle: string; platform: string; follower_count: number; avg_engagement_rate?: string;
}): Promise<Influencer> {
  const token = getToken();
  const BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";
  const res = await fetch(`${BASE}/api/v1/influencers`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(body),
  });
  if (!res.ok) { const b = await res.json().catch(() => ({})); throw new Error(b?.error?.message ?? "Failed"); }
  return res.json();
}

const PLATFORM_ICON: Record<string, React.ElementType> = { youtube: Play };

const TIER_BADGE: Record<string, string> = {
  nano:  "bg-gray-100 text-gray-600",
  micro: "bg-sky-100 text-sky-700",
  macro: "bg-violet-100 text-violet-700",
  mega:  "bg-amber-100 text-amber-700",
};

const STATUS_COLOR: Record<string, string> = {
  pending:  "text-amber-600", approved: "text-emerald-600", blocked: "text-red-500",
};

const inp = "w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 placeholder-gray-400 shadow-sm focus:border-violet-500 focus:outline-none focus:ring-2 focus:ring-violet-500/20";

function AddModal({ onClose }: { onClose: () => void }) {
  const qc = useQueryClient();
  const [form, setForm] = useState({ handle: "", platform: "instagram", follower_count: "", avg_engagement_rate: "" });
  const f = (k: string, v: string) => setForm((p) => ({ ...p, [k]: v }));
  const mut = useMutation({
    mutationFn: createInfluencer,
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["influencers"] }); onClose(); },
  });
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-2xl border border-gray-200 bg-white p-6 shadow-xl">
        <h2 className="mb-5 text-base font-semibold text-gray-900">Add Influencer</h2>
        <div className="space-y-4">
          <div>
            <label className="mb-1.5 block text-sm font-medium text-gray-700">Handle *</label>
            <input value={form.handle} onChange={(e) => f("handle", e.target.value)} placeholder="@handle" className={inp} />
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-medium text-gray-700">Platform</label>
            <select value={form.platform} onChange={(e) => f("platform", e.target.value)}
              className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-violet-500 focus:outline-none">
              {["instagram","tiktok","youtube","twitter","snapchat"].map((p) => <option key={p} value={p}>{p}</option>)}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1.5 block text-sm font-medium text-gray-700">Followers *</label>
              <input value={form.follower_count} onChange={(e) => f("follower_count", e.target.value)} type="number" placeholder="250000" className={inp} />
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-medium text-gray-700">ER (%)</label>
              <input value={form.avg_engagement_rate} onChange={(e) => f("avg_engagement_rate", e.target.value)} type="number" step="0.01" placeholder="3.5" className={inp} />
            </div>
          </div>
          {mut.error && <p className="text-sm text-red-500">{(mut.error as Error).message}</p>}
          <div className="flex gap-3 pt-2">
            <button onClick={onClose} className="flex-1 rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors">Cancel</button>
            <button disabled={!form.handle || !form.follower_count || mut.isPending}
              onClick={() => mut.mutate({ handle: form.handle, platform: form.platform, follower_count: parseInt(form.follower_count), ...(form.avg_engagement_rate ? { avg_engagement_rate: form.avg_engagement_rate } : {}) })}
              className="flex-1 rounded-lg bg-violet-600 px-4 py-2 text-sm font-semibold text-white hover:bg-violet-700 disabled:opacity-50 transition-colors">
              {mut.isPending ? "Adding…" : "Add"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function InfluencersPage() {
  const [search, setSearch] = useState("");
  const [showAdd, setShowAdd] = useState(false);
  const { data, isLoading } = useQuery({
    queryKey: ["influencers", search],
    queryFn: () => listInfluencers({ ...(search ? { q: search } : {}), limit: 50 }),
  });

  return (
    <>
      {showAdd && <AddModal onClose={() => setShowAdd(false)} />}
      <div className="space-y-5">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-gray-900">Influencers</h2>
            <p className="mt-0.5 text-sm text-gray-400">{data?.length ?? 0} found</p>
          </div>
          <button onClick={() => setShowAdd(true)}
            className="flex items-center gap-2 rounded-lg bg-violet-600 px-3 py-2 text-sm font-semibold text-white shadow-sm hover:bg-violet-700 transition-colors">
            <Users size={14} />Add Influencer
          </button>
        </div>

        <div className="relative">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search by handle or name…"
            className="w-full rounded-lg border border-gray-300 bg-white py-2 pl-9 pr-4 text-sm text-gray-900 placeholder-gray-400 shadow-sm focus:border-violet-500 focus:outline-none focus:ring-2 focus:ring-violet-500/20" />
        </div>

        {isLoading && <div className="space-y-2">{[...Array(5)].map((_, i) => <div key={i} className="h-14 animate-pulse rounded-xl bg-gray-100" />)}</div>}

        {!isLoading && data?.length === 0 && (
          <div className="flex flex-col items-center gap-3 rounded-xl border-2 border-dashed border-gray-200 py-20">
            <Users size={28} className="text-gray-300" />
            <p className="text-sm text-gray-400">No influencers yet.</p>
            <button onClick={() => setShowAdd(true)} className="rounded-lg bg-violet-600 px-4 py-2 text-sm font-semibold text-white hover:bg-violet-700 transition-colors">
              Add your first influencer
            </button>
          </div>
        )}

        {data && data.length > 0 && (
          <div className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-100 bg-gray-50">
                  {["Handle","Platform","Followers","ER%","Tier","Status"].map((h) => (
                    <th key={h} className={`px-4 py-3 text-xs font-semibold uppercase tracking-wider text-gray-500 ${h === "Followers" || h === "ER%" ? "text-right" : h === "Tier" || h === "Status" ? "text-center" : "text-left"}`}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {data.map((inf) => {
                  const PIcon = PLATFORM_ICON[inf.platform];
                  return (
                    <tr key={inf.id} className="hover:bg-gray-50 transition-colors">
                      <td className="px-4 py-3 font-medium text-gray-900">@{inf.handle}</td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1.5 text-gray-500">
                          {PIcon && <PIcon size={12} />}
                          <span className="capitalize text-sm">{inf.platform}</span>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right text-gray-700">{inf.follower_count.toLocaleString()}</td>
                      <td className="px-4 py-3 text-right text-gray-700">{inf.avg_engagement_rate}%</td>
                      <td className="px-4 py-3 text-center">
                        <span className={`rounded-full px-2 py-0.5 text-xs font-medium capitalize ${TIER_BADGE[inf.tier] ?? "bg-gray-100 text-gray-600"}`}>{inf.tier}</span>
                      </td>
                      <td className={`px-4 py-3 text-center text-xs font-medium capitalize ${STATUS_COLOR[inf.status] ?? "text-gray-400"}`}>{inf.status}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );
}
