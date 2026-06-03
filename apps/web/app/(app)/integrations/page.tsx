"use client";

import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Plug, X, RefreshCw, Loader2, CheckCircle2, AlertTriangle, Unplug, Webhook,
} from "lucide-react";
import {
  listIntegrations, connectIntegration, syncIntegration, disconnectIntegration,
  type Integration, type IntegrationProvider, type IntegrationStatus,
} from "@/lib/api";
import { timeAgo } from "@/lib/format";

// ── Provider catalog ──────────────────────────────────────────────────

const PROVIDERS: { key: IntegrationProvider; label: string; category: string; hint: string }[] = [
  { key: "google_analytics", label: "Google Analytics 4", category: "Analytics", hint: "GA4 property ID" },
  { key: "google_ads", label: "Google Ads", category: "Advertising", hint: "Customer ID" },
  { key: "meta_ads", label: "Meta Ads", category: "Advertising", hint: "Ad account ID" },
  { key: "linkedin_ads", label: "LinkedIn Ads", category: "Advertising", hint: "Ad account ID" },
  { key: "tiktok_ads", label: "TikTok Ads", category: "Advertising", hint: "Advertiser ID" },
  { key: "twitter", label: "X (Twitter)", category: "Social", hint: "Handle" },
  { key: "youtube", label: "YouTube", category: "Social", hint: "Channel ID" },
  { key: "crm_generic", label: "CRM", category: "Data", hint: "Instance URL" },
  { key: "erp_generic", label: "ERP", category: "Data", hint: "Instance URL" },
  { key: "webhook", label: "Webhook", category: "Data", hint: "Endpoint URL" },
];

const STATUS_BADGE: Record<IntegrationStatus, { cls: string; icon: typeof CheckCircle2; label: string }> = {
  active: { cls: "bg-emerald-100 text-emerald-700", icon: CheckCircle2, label: "Connected" },
  paused: { cls: "bg-amber-100 text-amber-700", icon: AlertTriangle, label: "Paused" },
  error: { cls: "bg-red-100 text-red-700", icon: AlertTriangle, label: "Error" },
  disconnected: { cls: "bg-gray-100 text-gray-500", icon: Unplug, label: "Disconnected" },
};

const inp = "w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 placeholder-gray-400 shadow-sm focus:border-violet-500 focus:outline-none focus:ring-2 focus:ring-violet-500/20";

function providerInitials(label: string): string {
  return label.replace(/[^a-zA-Z0-9 ]/g, "").split(" ").map((w) => w[0]).join("").slice(0, 2).toUpperCase();
}

// ── Connect modal ─────────────────────────────────────────────────────

function ConnectModal({ provider, onClose }: {
  provider: (typeof PROVIDERS)[number]; onClose: () => void;
}) {
  const qc = useQueryClient();
  const [apiKey, setApiKey] = useState("");
  const [accountId, setAccountId] = useState("");

  const mut = useMutation({
    mutationFn: () => connectIntegration({
      provider: provider.key,
      credentials: { api_key: apiKey },
      config: accountId ? { account_id: accountId } : {},
    }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["integrations"] }); onClose(); },
  });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-4 backdrop-blur-sm" onClick={onClose}>
      <div className="w-full max-w-md rounded-2xl border border-gray-200 bg-white p-6 shadow-xl" onClick={(e) => e.stopPropagation()}>
        <div className="mb-1 flex items-center justify-between">
          <h2 className="text-base font-semibold text-gray-900">Connect {provider.label}</h2>
          <button onClick={onClose} className="rounded p-1 text-gray-400 hover:bg-gray-100"><X size={15} /></button>
        </div>
        <p className="mb-5 text-xs text-gray-400">
          Credentials are sent to the ORKA backend and stored encrypted — they never stay in the browser.
        </p>
        <div className="space-y-4">
          <div>
            <label className="mb-1.5 block text-sm font-medium text-gray-700">API key / access token *</label>
            <input value={apiKey} onChange={(e) => setApiKey(e.target.value)} type="password" placeholder="••••••••••••" className={inp} />
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-medium text-gray-700">{provider.hint}</label>
            <input value={accountId} onChange={(e) => setAccountId(e.target.value)} placeholder={provider.hint} className={inp} />
          </div>
          {mut.error && <p className="text-sm text-red-500">{(mut.error as Error).message}</p>}
          <div className="flex gap-3 pt-1">
            <button onClick={onClose} className="flex-1 rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors">Cancel</button>
            <button disabled={!apiKey || mut.isPending} onClick={() => mut.mutate()}
              className="flex-1 rounded-lg bg-violet-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-violet-700 disabled:opacity-50 transition-colors">
              {mut.isPending ? "Connecting…" : "Connect"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// ── Provider card ─────────────────────────────────────────────────────

function ProviderCard({ provider, integration }: {
  provider: (typeof PROVIDERS)[number]; integration: Integration | undefined;
}) {
  const qc = useQueryClient();
  const [connectOpen, setConnectOpen] = useState(false);
  const connected = integration && integration.status !== "disconnected";

  const sync = useMutation({
    mutationFn: () => syncIntegration(integration!.id),
    onSuccess: () => setTimeout(() => qc.invalidateQueries({ queryKey: ["integrations"] }), 1200),
  });
  const disconnect = useMutation({
    mutationFn: () => disconnectIntegration(integration!.id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["integrations"] }),
  });

  const badge = integration ? STATUS_BADGE[integration.status] : null;

  return (
    <>
      {connectOpen && <ConnectModal provider={provider} onClose={() => setConnectOpen(false)} />}
      <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm transition-all hover:border-violet-200 hover:shadow-md">
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-gray-100 text-sm font-bold text-gray-600">
              {provider.key === "webhook" ? <Webhook size={18} /> : providerInitials(provider.label)}
            </div>
            <div>
              <p className="text-sm font-semibold text-gray-900">{provider.label}</p>
              <p className="text-xs text-gray-400">{provider.category}</p>
            </div>
          </div>
          {badge && (
            <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ${badge.cls}`}>
              <badge.icon size={11} /> {badge.label}
            </span>
          )}
        </div>

        {connected ? (
          <>
            <p className="mt-3 text-xs text-gray-400">
              {integration!.last_synced_at ? `Last synced ${timeAgo(integration!.last_synced_at)}` : "Never synced"}
            </p>
            <div className="mt-3 flex gap-2">
              <button onClick={() => sync.mutate()} disabled={sync.isPending}
                className="inline-flex items-center gap-1.5 rounded-lg bg-violet-50 px-2.5 py-1.5 text-xs font-medium text-violet-600 hover:bg-violet-100 disabled:opacity-50 transition-colors">
                {sync.isPending ? <Loader2 size={12} className="animate-spin" /> : <RefreshCw size={12} />} Sync now
              </button>
              <button onClick={() => disconnect.mutate()} disabled={disconnect.isPending}
                className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 px-2.5 py-1.5 text-xs font-medium text-gray-500 hover:bg-gray-50 disabled:opacity-50 transition-colors">
                <Unplug size={12} /> Disconnect
              </button>
            </div>
          </>
        ) : (
          <button onClick={() => setConnectOpen(true)}
            className="mt-4 inline-flex items-center gap-1.5 rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors">
            <Plug size={13} /> Connect
          </button>
        )}
      </div>
    </>
  );
}

// ── Page ──────────────────────────────────────────────────────────────

export default function IntegrationsPage() {
  const { data: integrations, isLoading } = useQuery({
    queryKey: ["integrations"],
    queryFn: listIntegrations,
  });

  const byProvider = new Map((integrations ?? []).map((i) => [i.provider, i]));
  const connectedCount = (integrations ?? []).filter((i) => i.status === "active").length;

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-base font-semibold text-gray-900">Integrations</h2>
        <p className="mt-0.5 text-sm text-gray-400">
          {connectedCount} connected · pull live data from your marketing platforms.
        </p>
      </div>

      {isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {[...Array(6)].map((_, i) => <div key={i} className="h-32 animate-pulse rounded-xl bg-gray-100" />)}
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {PROVIDERS.map((p) => (
            <ProviderCard key={p.key} provider={p} integration={byProvider.get(p.key)} />
          ))}
        </div>
      )}
    </div>
  );
}
