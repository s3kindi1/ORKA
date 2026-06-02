"use client";

import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Save, Building, Bell, Palette, Globe } from "lucide-react";
import { getSettings, updateSettings, getMyOrg, type OrgSettings } from "@/lib/api";

const TIMEZONES = [
  "Asia/Muscat", "Asia/Dubai", "Asia/Riyadh", "Asia/Kuwait",
  "Asia/Qatar", "Asia/Bahrain", "Asia/Tehran", "Europe/London", "UTC",
];

const LANGUAGES = [
  { code: "en", label: "English" },
  { code: "ar", label: "Arabic (العربية)" },
];

const THEMES = [
  { value: "dark",   label: "Dark" },
  { value: "light",  label: "Light" },
  { value: "system", label: "System" },
];

function Section({ title, icon: Icon, children }: { title: string; icon: React.ElementType; children: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900 p-6">
      <div className="mb-5 flex items-center gap-2 border-b border-slate-800 pb-4">
        <Icon size={15} className="text-slate-400" />
        <h3 className="text-sm font-semibold text-white">{title}</h3>
      </div>
      {children}
    </div>
  );
}

function Toggle({ checked, onChange, label, description }: {
  checked: boolean; onChange: (v: boolean) => void; label: string; description?: string;
}) {
  return (
    <div className="flex items-center justify-between py-2">
      <div>
        <p className="text-sm font-medium text-slate-200">{label}</p>
        {description && <p className="text-xs text-slate-500">{description}</p>}
      </div>
      <button
        onClick={() => onChange(!checked)}
        className={`relative h-5 w-9 rounded-full transition-colors ${checked ? "bg-violet-600" : "bg-slate-700"}`}
      >
        <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white transition-transform ${checked ? "left-4" : "left-0.5"}`} />
      </button>
    </div>
  );
}

export default function SettingsPage() {
  const qc = useQueryClient();
  const { data: settings, isLoading } = useQuery({ queryKey: ["settings"], queryFn: getSettings });
  const { data: org } = useQuery({ queryKey: ["org"], queryFn: getMyOrg });

  const [form, setForm] = useState<Partial<OrgSettings>>({});
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (settings) setForm(settings);
  }, [settings]);

  const mut = useMutation({
    mutationFn: updateSettings,
    onSuccess: (data) => {
      qc.setQueryData(["settings"], data);
      setSaved(true);
      setTimeout(() => setSaved(false), 2500);
    },
  });

  const f = (k: keyof OrgSettings, v: unknown) => setForm((p) => ({ ...p, [k]: v }));

  if (isLoading) {
    return <div className="space-y-4">{[...Array(3)].map((_, i) => <div key={i} className="h-40 animate-pulse rounded-xl bg-slate-800" />)}</div>;
  }

  return (
    <div className="max-w-2xl space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-semibold text-white">Settings</h2>
          <p className="mt-0.5 text-sm text-slate-400">{org?.name}</p>
        </div>
        <button
          disabled={mut.isPending}
          onClick={() => mut.mutate(form)}
          className={`flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition-colors disabled:opacity-50 ${
            saved ? "bg-emerald-600 text-white" : "bg-violet-600 text-white hover:bg-violet-500"
          }`}
        >
          <Save size={14} />
          {mut.isPending ? "Saving…" : saved ? "Saved!" : "Save Changes"}
        </button>
      </div>

      {/* Organisation */}
      <Section title="Organisation" icon={Building}>
        <div className="space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-400">Organisation name</label>
            <input value={org?.name ?? ""} disabled
              className="w-full rounded-lg border border-slate-700 bg-slate-800/50 px-3 py-2 text-sm text-slate-400 cursor-not-allowed" />
            <p className="mt-1 text-xs text-slate-600">Contact support to change your org name.</p>
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-400">Slug</label>
            <input value={org?.slug ?? ""} disabled
              className="w-full rounded-lg border border-slate-700 bg-slate-800/50 px-3 py-2 text-sm text-slate-400 cursor-not-allowed font-mono" />
          </div>
        </div>
      </Section>

      {/* Appearance */}
      <Section title="Appearance" icon={Palette}>
        <div className="space-y-4">
          <div>
            <label className="mb-2 block text-xs font-medium text-slate-400">Theme</label>
            <div className="flex gap-2">
              {THEMES.map(({ value, label }) => (
                <button key={value} onClick={() => f("theme", value)}
                  className={`flex-1 rounded-lg border py-2 text-sm font-medium transition-colors ${
                    form.theme === value
                      ? "border-violet-500 bg-violet-600/20 text-violet-300"
                      : "border-slate-700 text-slate-400 hover:border-slate-600"
                  }`}>{label}</button>
              ))}
            </div>
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-400">Primary colour</label>
            <div className="flex items-center gap-3">
              <input type="color"
                value={form.branding?.primary_color ?? "#7c3aed"}
                onChange={(e) => f("branding", { ...(form.branding ?? {}), primary_color: e.target.value })}
                className="h-9 w-14 cursor-pointer rounded-lg border border-slate-700 bg-slate-800 p-0.5" />
              <input value={form.branding?.primary_color ?? "#7c3aed"}
                onChange={(e) => f("branding", { ...(form.branding ?? {}), primary_color: e.target.value })}
                placeholder="#7c3aed" maxLength={7}
                className="w-32 rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 font-mono text-sm text-white placeholder-slate-500 focus:border-violet-500 focus:outline-none" />
            </div>
          </div>
        </div>
      </Section>

      {/* Localisation */}
      <Section title="Language & Region" icon={Globe}>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-400">Language</label>
            <select value={form.language ?? "en"} onChange={(e) => f("language", e.target.value)}
              className="w-full rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-sm text-white focus:border-violet-500 focus:outline-none">
              {LANGUAGES.map(({ code, label }) => <option key={code} value={code}>{label}</option>)}
            </select>
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-400">Timezone</label>
            <select value={form.timezone ?? "Asia/Muscat"} onChange={(e) => f("timezone", e.target.value)}
              className="w-full rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-sm text-white focus:border-violet-500 focus:outline-none">
              {TIMEZONES.map((tz) => <option key={tz} value={tz}>{tz}</option>)}
            </select>
          </div>
        </div>
      </Section>

      {/* Notifications */}
      <Section title="Notifications" icon={Bell}>
        <div className="divide-y divide-slate-800">
          <Toggle
            checked={form.notifications_enabled ?? true}
            onChange={(v) => f("notifications_enabled", v)}
            label="In-app notifications"
            description="Budget alerts, campaign approvals, and system events"
          />
          <Toggle
            checked={form.email_notifications_enabled ?? true}
            onChange={(v) => f("email_notifications_enabled", v)}
            label="Email notifications"
            description="Receive key alerts via email"
          />
        </div>
      </Section>

      {mut.error && (
        <p className="rounded-lg bg-rose-500/10 px-4 py-2 text-sm text-rose-400">
          {(mut.error as Error).message}
        </p>
      )}
    </div>
  );
}
