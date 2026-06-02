"use client";

import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Search, Users, Play, Tv } from "lucide-react";
import { listInfluencers, getToken, type Influencer } from "@/lib/api";

// Inline create helper using the same base
async function createInfluencer(body: {
  handle: string;
  platform: string;
  follower_count: number;
  avg_engagement_rate?: string;
  niche_tags?: string[];
}): Promise<Influencer> {
  const token = getToken();
  const BASE =
    process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";
  const res = await fetch(`${BASE}/api/v1/influencers`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const b = await res.json().catch(() => ({}));
    throw new Error(b?.error?.message ?? "Failed");
  }
  return res.json();
}

const PLATFORM_ICON: Record<string, React.ElementType> = {
  youtube: Play,
  tv: Tv,
};

const TIER_COLOR: Record<string, string> = {
  nano: "bg-slate-700 text-slate-300",
  micro: "bg-sky-500/20 text-sky-300",
  macro: "bg-violet-500/20 text-violet-300",
  mega: "bg-amber-500/20 text-amber-300",
};

const STATUS_COLOR: Record<string, string> = {
  pending: "text-amber-400",
  approved: "text-emerald-400",
  blocked: "text-rose-400",
};

function AddModal({ onClose }: { onClose: () => void }) {
  const qc = useQueryClient();
  const [form, setForm] = useState({
    handle: "",
    platform: "instagram",
    follower_count: "",
    avg_engagement_rate: "",
  });
  const mut = useMutation({
    mutationFn: createInfluencer,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["influencers"] });
      onClose();
    },
  });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
      <div className="w-full max-w-md rounded-xl border border-slate-700 bg-slate-900 p-6 shadow-2xl">
        <h2 className="mb-5 text-base font-semibold text-white">Add Influencer</h2>
        <div className="space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-400">Handle *</label>
            <input
              value={form.handle}
              onChange={(e) => setForm({ ...form, handle: e.target.value })}
              placeholder="@handle"
              className="w-full rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-violet-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-400">Platform</label>
            <select
              value={form.platform}
              onChange={(e) => setForm({ ...form, platform: e.target.value })}
              className="w-full rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-sm text-white focus:border-violet-500 focus:outline-none"
            >
              {["instagram", "tiktok", "youtube", "twitter", "snapchat"].map((p) => (
                <option key={p} value={p}>{p}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-400">Followers *</label>
            <input
              value={form.follower_count}
              onChange={(e) => setForm({ ...form, follower_count: e.target.value })}
              type="number"
              placeholder="250000"
              className="w-full rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-violet-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-400">Avg Engagement Rate (%)</label>
            <input
              value={form.avg_engagement_rate}
              onChange={(e) => setForm({ ...form, avg_engagement_rate: e.target.value })}
              type="number"
              step="0.01"
              placeholder="3.5"
              className="w-full rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-violet-500 focus:outline-none"
            />
          </div>
          {mut.error && (
            <p className="text-sm text-rose-400">{(mut.error as Error).message}</p>
          )}
          <div className="flex gap-3 pt-2">
            <button onClick={onClose} className="flex-1 rounded-lg border border-slate-700 px-4 py-2 text-sm text-slate-300 hover:bg-slate-800">Cancel</button>
            <button
              disabled={!form.handle || !form.follower_count || mut.isPending}
              onClick={() => mut.mutate({
                handle: form.handle,
                platform: form.platform,
                follower_count: parseInt(form.follower_count),
                ...(form.avg_engagement_rate ? { avg_engagement_rate: form.avg_engagement_rate } : {}),
              })}
              className="flex-1 rounded-lg bg-violet-600 px-4 py-2 text-sm font-semibold text-white hover:bg-violet-500 disabled:opacity-50"
            >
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
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold text-white">Influencers</h2>
            <p className="mt-0.5 text-sm text-slate-400">{data?.length ?? 0} found</p>
          </div>
          <button
            onClick={() => setShowAdd(true)}
            className="flex items-center gap-2 rounded-lg bg-violet-600 px-3 py-2 text-sm font-semibold text-white hover:bg-violet-500"
          >
            <Users size={15} /> Add Influencer
          </button>
        </div>

        <div className="relative">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by handle or name…"
            className="w-full rounded-lg border border-slate-800 bg-slate-900 py-2 pl-9 pr-4 text-sm text-white placeholder-slate-500 focus:border-violet-500 focus:outline-none"
          />
        </div>

        {isLoading && (
          <div className="space-y-3">
            {[...Array(5)].map((_, i) => (
              <div key={i} className="h-16 animate-pulse rounded-xl bg-slate-800" />
            ))}
          </div>
        )}

        {!isLoading && data?.length === 0 && (
          <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-slate-800 py-20">
            <Users size={32} className="text-slate-700" />
            <p className="text-sm text-slate-500">No influencers yet.</p>
            <button onClick={() => setShowAdd(true)} className="rounded-lg bg-violet-600 px-4 py-2 text-sm font-semibold text-white hover:bg-violet-500">
              Add your first influencer
            </button>
          </div>
        )}

        {data && data.length > 0 && (
          <div className="overflow-hidden rounded-xl border border-slate-800">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-800 bg-slate-900">
                  <th className="px-4 py-3 text-left text-xs font-medium uppercase tracking-wider text-slate-500">Handle</th>
                  <th className="px-4 py-3 text-left text-xs font-medium uppercase tracking-wider text-slate-500">Platform</th>
                  <th className="px-4 py-3 text-right text-xs font-medium uppercase tracking-wider text-slate-500">Followers</th>
                  <th className="px-4 py-3 text-right text-xs font-medium uppercase tracking-wider text-slate-500">ER%</th>
                  <th className="px-4 py-3 text-center text-xs font-medium uppercase tracking-wider text-slate-500">Tier</th>
                  <th className="px-4 py-3 text-center text-xs font-medium uppercase tracking-wider text-slate-500">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800 bg-slate-900/50">
                {data.map((inf) => {
                  const PlatIcon = PLATFORM_ICON[inf.platform];
                  return (
                    <tr key={inf.id} className="hover:bg-slate-800/60">
                      <td className="px-4 py-3 font-medium text-white">@{inf.handle}</td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1.5 text-slate-400">
                          {PlatIcon && <PlatIcon size={13} />}
                          <span className="capitalize">{inf.platform}</span>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right text-slate-300">{inf.follower_count.toLocaleString()}</td>
                      <td className="px-4 py-3 text-right text-slate-300">{inf.avg_engagement_rate}%</td>
                      <td className="px-4 py-3 text-center">
                        <span className={`rounded-full px-2 py-0.5 text-xs font-medium capitalize ${TIER_COLOR[inf.tier] ?? "bg-slate-700 text-slate-300"}`}>
                          {inf.tier}
                        </span>
                      </td>
                      <td className={`px-4 py-3 text-center text-xs font-medium capitalize ${STATUS_COLOR[inf.status] ?? "text-slate-400"}`}>
                        {inf.status}
                      </td>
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
