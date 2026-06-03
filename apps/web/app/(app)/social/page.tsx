"use client";

import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Radio, Plus, X, AlertTriangle, TrendingUp, Hash, Swords, Loader2, MessageSquare,
} from "lucide-react";
import {
  listTopics, createTopic, getTopicSummary, listCompetitors, createCompetitor,
  type SocialTopic,
} from "@/lib/api";

const SENTIMENT_COLOR: Record<string, string> = {
  positive: "bg-emerald-500", neutral: "bg-gray-400", negative: "bg-rose-500", crisis: "bg-red-600",
};
const SENTIMENT_TEXT: Record<string, string> = {
  positive: "text-emerald-600", neutral: "text-gray-500", negative: "text-rose-600", crisis: "text-red-700",
};
const inp = "w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 placeholder-gray-400 shadow-sm focus:border-violet-500 focus:outline-none focus:ring-2 focus:ring-violet-500/20";

// ── Add-topic modal ───────────────────────────────────────────────────

function AddTopicModal({ onClose }: { onClose: () => void }) {
  const qc = useQueryClient();
  const [name, setName] = useState("");
  const [keywords, setKeywords] = useState("");
  const mut = useMutation({
    mutationFn: () => createTopic({ name, keywords: keywords.split(",").map((k) => k.trim()).filter(Boolean) }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["social-topics"] }); onClose(); },
  });
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-4 backdrop-blur-sm" onClick={onClose}>
      <div className="w-full max-w-md rounded-2xl border border-gray-200 bg-white p-6 shadow-xl" onClick={(e) => e.stopPropagation()}>
        <div className="mb-5 flex items-center justify-between">
          <h2 className="text-base font-semibold text-gray-900">Track a topic</h2>
          <button onClick={onClose} className="rounded p-1 text-gray-400 hover:bg-gray-100"><X size={15} /></button>
        </div>
        <div className="space-y-4">
          <div>
            <label className="mb-1.5 block text-sm font-medium text-gray-700">Topic name *</label>
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Our Brand" className={inp} />
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-medium text-gray-700">Keywords (comma-separated)</label>
            <input value={keywords} onChange={(e) => setKeywords(e.target.value)} placeholder="brand, product, #campaign" className={inp} />
          </div>
          {mut.error && <p className="text-sm text-red-500">{(mut.error as Error).message}</p>}
          <div className="flex gap-3 pt-1">
            <button onClick={onClose} className="flex-1 rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50">Cancel</button>
            <button disabled={!name || mut.isPending} onClick={() => mut.mutate()}
              className="flex-1 rounded-lg bg-violet-600 px-4 py-2 text-sm font-semibold text-white hover:bg-violet-700 disabled:opacity-50">
              {mut.isPending ? "Adding…" : "Track"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// ── Sentiment panel ───────────────────────────────────────────────────

function SentimentPanel({ topic }: { topic: SocialTopic }) {
  const { data, isLoading } = useQuery({
    queryKey: ["social-summary", topic.id],
    queryFn: () => getTopicSummary(topic.id, 7),
  });

  if (isLoading) return <div className="h-64 animate-pulse rounded-xl bg-gray-100" />;
  if (!data) return null;

  const sentiments = Object.entries(data.sentiment);
  const sovEntries = Object.entries(data.share_of_voice).sort((a, b) => b[1] - a[1]);
  const sovMax = Math.max(1, ...sovEntries.map(([, v]) => v));

  return (
    <div className="space-y-4">
      {data.is_crisis && (
        <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
          <AlertTriangle size={15} /> Crisis signal — {data.negative_pct}% of mentions are negative in the last {data.days} days.
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Sentiment distribution */}
        <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-gray-800">Sentiment · last {data.days} days</h3>
            <span className="inline-flex items-center gap-1 text-xs text-gray-400"><MessageSquare size={12} /> {data.total_mentions} mentions</span>
          </div>
          {data.total_mentions === 0 ? (
            <p className="py-8 text-center text-sm text-gray-400">No mentions ingested yet.</p>
          ) : (
            <>
              <div className="mb-3 flex h-3 w-full overflow-hidden rounded-full bg-gray-100">
                {sentiments.map(([label, count]) => (
                  <div key={label} className={SENTIMENT_COLOR[label] ?? "bg-gray-400"}
                    style={{ width: `${(count / data.total_mentions) * 100}%` }} title={`${label}: ${count}`} />
                ))}
              </div>
              <div className="space-y-1.5">
                {sentiments.map(([label, count]) => (
                  <div key={label} className="flex items-center justify-between text-sm">
                    <span className="flex items-center gap-2 capitalize text-gray-600">
                      <span className={`h-2.5 w-2.5 rounded-full ${SENTIMENT_COLOR[label] ?? "bg-gray-400"}`} /> {label}
                    </span>
                    <span className={`font-medium ${SENTIMENT_TEXT[label] ?? "text-gray-600"}`}>
                      {count} · {Math.round((count / data.total_mentions) * 100)}%
                    </span>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>

        {/* Share of voice */}
        <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
          <h3 className="mb-4 flex items-center gap-2 text-sm font-semibold text-gray-800"><TrendingUp size={14} className="text-gray-400" /> Share of voice (reach)</h3>
          {sovEntries.length === 0 ? (
            <p className="py-8 text-center text-sm text-gray-400">No reach data yet.</p>
          ) : (
            <div className="space-y-2.5">
              {sovEntries.map(([platform, reach]) => (
                <div key={platform}>
                  <div className="mb-1 flex justify-between text-xs">
                    <span className="capitalize text-gray-600">{platform.replace(/_/g, " ")}</span>
                    <span className="font-medium text-gray-500">{reach.toLocaleString()}</span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-gray-100">
                    <div className="h-full rounded-full bg-violet-500" style={{ width: `${(reach / sovMax) * 100}%` }} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ── Competitors ───────────────────────────────────────────────────────

function Competitors() {
  const qc = useQueryClient();
  const [name, setName] = useState("");
  const { data: competitors } = useQuery({ queryKey: ["social-competitors"], queryFn: listCompetitors });
  const add = useMutation({
    mutationFn: () => createCompetitor(name),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["social-competitors"] }); setName(""); },
  });
  return (
    <div className="rounded-xl border border-gray-200 bg-white shadow-sm">
      <div className="flex items-center gap-2 border-b border-gray-100 px-5 py-3.5">
        <Swords size={14} className="text-gray-400" />
        <h3 className="text-sm font-semibold text-gray-800">Competitors</h3>
      </div>
      <div className="p-5">
        <div className="mb-3 flex gap-2">
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Competitor name" className={inp}
            onKeyDown={(e) => { if (e.key === "Enter" && name) add.mutate(); }} />
          <button disabled={!name || add.isPending} onClick={() => add.mutate()}
            className="shrink-0 rounded-lg bg-violet-600 px-3 py-2 text-sm font-semibold text-white hover:bg-violet-700 disabled:opacity-50">
            {add.isPending ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />}
          </button>
        </div>
        {!competitors?.length ? (
          <p className="py-4 text-center text-sm text-gray-400">No competitors tracked yet.</p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {competitors.map((c) => (
              <span key={c.id} className="inline-flex items-center gap-1.5 rounded-full bg-gray-100 px-3 py-1 text-sm text-gray-700">
                <Swords size={11} className="text-gray-400" /> {c.name}
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

// ── Page ──────────────────────────────────────────────────────────────

export default function SocialPage() {
  const [addOpen, setAddOpen] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const { data: topics, isLoading } = useQuery({ queryKey: ["social-topics"], queryFn: listTopics });

  const selected = topics?.find((t) => t.id === selectedId) ?? topics?.[0] ?? null;

  return (
    <div className="space-y-5">
      {addOpen && <AddTopicModal onClose={() => setAddOpen(false)} />}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-base font-semibold text-gray-900">Social Intelligence</h2>
          <p className="mt-0.5 text-sm text-gray-400">Listening, sentiment, and share-of-voice for your tracked topics.</p>
        </div>
        <button onClick={() => setAddOpen(true)} className="inline-flex items-center gap-2 rounded-lg bg-violet-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-violet-700">
          <Plus size={14} /> Track topic
        </button>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[260px_1fr]">
        {/* Topics list */}
        <div className="space-y-4">
          <div className="rounded-xl border border-gray-200 bg-white shadow-sm">
            <div className="flex items-center gap-2 border-b border-gray-100 px-5 py-3.5">
              <Radio size={14} className="text-gray-400" />
              <h3 className="text-sm font-semibold text-gray-800">Tracked topics</h3>
            </div>
            <div className="divide-y divide-gray-50">
              {isLoading && <p className="px-5 py-6 text-center text-sm text-gray-400">Loading…</p>}
              {!isLoading && !topics?.length && (
                <p className="px-5 py-8 text-center text-sm text-gray-400">No topics yet. Track one to start listening.</p>
              )}
              {topics?.map((t) => (
                <button key={t.id} onClick={() => setSelectedId(t.id)}
                  className={`flex w-full items-center gap-2 px-5 py-3 text-left transition-colors ${
                    selected?.id === t.id ? "bg-violet-50" : "hover:bg-gray-50"
                  }`}>
                  <Hash size={13} className={selected?.id === t.id ? "text-violet-500" : "text-gray-300"} />
                  <div className="min-w-0">
                    <p className={`truncate text-sm font-medium ${selected?.id === t.id ? "text-violet-700" : "text-gray-800"}`}>{t.name}</p>
                    {t.keywords.length > 0 && <p className="truncate text-xs text-gray-400">{t.keywords.join(", ")}</p>}
                  </div>
                </button>
              ))}
            </div>
          </div>
          <Competitors />
        </div>

        {/* Selected topic intel */}
        <div>
          {selected ? <SentimentPanel topic={selected} /> : (
            <div className="flex flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed border-gray-200 py-24">
              <Radio size={28} className="text-gray-300" />
              <p className="text-sm text-gray-400">Track a topic to see sentiment and share-of-voice.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
