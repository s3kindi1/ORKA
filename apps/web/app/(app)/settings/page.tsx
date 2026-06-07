"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Save, Building2, Bell, Palette, Globe, User as UserIcon, Shield, Loader2,
  Check, KeyRound, Mail, ArrowRight, type LucideIcon,
} from "lucide-react";
import {
  getSettings, updateSettings, getMyOrg, getMe, updateProfile,
  enrollMfa, verifyMfa, disableMfa, requestPasswordReset,
  type OrgSettings,
} from "@/lib/api";

const TIMEZONES = ["Asia/Muscat", "Asia/Dubai", "Asia/Riyadh", "Asia/Kuwait", "Asia/Qatar", "Asia/Bahrain", "Europe/London", "UTC"];
const LANGUAGES = [{ code: "en", label: "English" }, { code: "ar", label: "Arabic (العربية)" }];
const THEMES = [{ value: "dark", label: "Dark" }, { value: "light", label: "Light" }, { value: "system", label: "System" }];
const inp = "w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-violet-500 focus:outline-none focus:ring-2 focus:ring-violet-500/20";
const sel = inp;
const btn = "inline-flex items-center gap-2 rounded-lg bg-violet-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-violet-700 disabled:opacity-50 transition-colors";

function Card({ title, icon: Icon, children, action }: { title: string; icon: LucideIcon; children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-gray-200 bg-white shadow-sm">
      <div className="flex items-center gap-2.5 border-b border-gray-100 px-5 py-4">
        <Icon size={15} className="text-gray-400" />
        <h3 className="text-sm font-semibold text-gray-800">{title}</h3>
        {action && <div className="ml-auto">{action}</div>}
      </div>
      <div className="p-5">{children}</div>
    </div>
  );
}

function Field({ label, children, hint }: { label: string; children: React.ReactNode; hint?: string }) {
  return (
    <div>
      <label className="mb-1.5 block text-sm font-medium text-gray-700">{label}</label>
      {children}
      {hint && <p className="mt-1 text-xs text-gray-400">{hint}</p>}
    </div>
  );
}

function Toggle({ checked, onChange, label, description }: { checked: boolean; onChange: (v: boolean) => void; label: string; description?: string }) {
  return (
    <div className="flex items-center justify-between py-3">
      <div><p className="text-sm font-medium text-gray-800">{label}</p>{description && <p className="text-xs text-gray-400">{description}</p>}</div>
      <button onClick={() => onChange(!checked)} className={`relative h-5 w-9 shrink-0 rounded-full transition-colors ${checked ? "bg-violet-600" : "bg-gray-200"}`}>
        <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow-sm transition-transform ${checked ? "translate-x-4" : "translate-x-0.5"}`} />
      </button>
    </div>
  );
}

function SaveBtn({ pending, saved, onClick }: { pending: boolean; saved: boolean; onClick: () => void }) {
  return (
    <button disabled={pending} onClick={onClick}
      className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold text-white shadow-sm transition-colors disabled:opacity-50 ${saved ? "bg-emerald-600" : "bg-violet-600 hover:bg-violet-700"}`}>
      {pending ? <Loader2 size={13} className="animate-spin" /> : <Save size={13} />}
      {pending ? "Saving…" : saved ? "Saved!" : "Save"}
    </button>
  );
}

// ── Profile tab ───────────────────────────────────────────────────────

function ProfileTab() {
  const qc = useQueryClient();
  const { data: me } = useQuery({ queryKey: ["me"], queryFn: getMe });
  const [form, setForm] = useState({ full_name: "", job_title: "", avatar_url: "" });
  const [saved, setSaved] = useState(false);
  useEffect(() => { if (me) setForm({ full_name: me.full_name ?? "", job_title: me.job_title ?? "", avatar_url: me.avatar_url ?? "" }); }, [me]);

  const mut = useMutation({
    mutationFn: () => updateProfile(form),
    onSuccess: (u) => { qc.setQueryData(["me"], u); setSaved(true); setTimeout(() => setSaved(false), 2500); },
  });

  const initials = form.full_name ? form.full_name.split(" ").map((n) => n[0]).join("").toUpperCase().slice(0, 2) : "?";

  return (
    <Card title="Your profile" icon={UserIcon} action={<SaveBtn pending={mut.isPending} saved={saved} onClick={() => mut.mutate()} />}>
      <div className="space-y-5">
        <div className="flex items-center gap-4">
          {form.avatar_url
            ? <img src={form.avatar_url} alt="" className="h-14 w-14 rounded-full object-cover" />
            : <span className="flex h-14 w-14 items-center justify-center rounded-full bg-violet-100 text-lg font-bold text-violet-600">{initials}</span>}
          <div className="min-w-0">
            <p className="text-sm font-medium text-gray-900">{me?.email}</p>
            <span className="mt-0.5 inline-block rounded-full bg-gray-100 px-2 py-0.5 text-xs font-medium capitalize text-gray-600">{me?.role?.replace("_", " ") ?? "—"}</span>
          </div>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Full name"><input value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} placeholder="Said Al-Rashdi" className={inp} /></Field>
          <Field label="Job title"><input value={form.job_title} onChange={(e) => setForm({ ...form, job_title: e.target.value })} placeholder="Marketing Manager" className={inp} /></Field>
        </div>
        <Field label="Avatar URL" hint="A link to your profile image (optional).">
          <input value={form.avatar_url} onChange={(e) => setForm({ ...form, avatar_url: e.target.value })} placeholder="https://…" className={inp} />
        </Field>
        <Field label="Email"><input value={me?.email ?? ""} disabled className={`${inp} cursor-not-allowed bg-gray-50 text-gray-400`} /></Field>
        {mut.error && <p className="text-sm text-red-500">{(mut.error as Error).message}</p>}
      </div>
    </Card>
  );
}

// ── Organisation tab ──────────────────────────────────────────────────

function OrganisationTab() {
  const qc = useQueryClient();
  const { data: settings } = useQuery({ queryKey: ["settings"], queryFn: getSettings });
  const { data: org } = useQuery({ queryKey: ["org"], queryFn: getMyOrg });
  const [form, setForm] = useState<Partial<OrgSettings>>({});
  const [saved, setSaved] = useState(false);
  const [copied, setCopied] = useState(false);
  useEffect(() => { if (settings) setForm(settings); }, [settings]);
  const f = (k: keyof OrgSettings, v: unknown) => setForm((p) => ({ ...p, [k]: v }));
  const brand = (k: string, v: string) => f("branding", { ...(form.branding ?? {}), [k]: v });

  const mut = useMutation({
    mutationFn: () => updateSettings(form),
    onSuccess: (d) => { qc.setQueryData(["settings"], d); setSaved(true); setTimeout(() => setSaved(false), 2500); },
  });

  return (
    <div className="space-y-5">
      <Card title="Organisation" icon={Building2}>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Name" hint="Contact support to change this."><input value={org?.name ?? ""} disabled className={`${inp} cursor-not-allowed bg-gray-50 text-gray-400`} /></Field>
          <Field label="Slug"><input value={org?.slug ?? ""} disabled className={`${inp} cursor-not-allowed bg-gray-50 font-mono text-gray-400`} /></Field>
          <Field label="Plan"><span className="inline-block rounded-full bg-violet-100 px-2.5 py-1 text-xs font-semibold capitalize text-violet-700">{org?.plan ?? "free"}</span></Field>
        </div>
        <div className="mt-4">
          <Field label="Workspace join code" hint="Share this so teammates can join your workspace as members at sign-up.">
            <div className="flex items-center gap-2">
              <input value={org?.join_code ?? ""} readOnly
                className={`${inp} cursor-default bg-gray-50 font-mono text-base tracking-[0.3em] text-gray-800`} />
              <button type="button" disabled={!org?.join_code}
                onClick={() => { if (org?.join_code) { navigator.clipboard.writeText(org.join_code); setCopied(true); setTimeout(() => setCopied(false), 1500); } }}
                className="shrink-0 rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50">
                {copied ? "Copied ✓" : "Copy"}
              </button>
            </div>
          </Field>
        </div>
      </Card>

      <Card title="Branding & appearance" icon={Palette} action={<SaveBtn pending={mut.isPending} saved={saved} onClick={() => mut.mutate()} />}>
        <div className="space-y-5">
          <Field label="Logo URL"><input value={form.branding?.logo_url ?? ""} onChange={(e) => brand("logo_url", e.target.value)} placeholder="https://…/logo.png" className={inp} /></Field>
          <div className="grid grid-cols-2 gap-4">
            {(["primary_color", "secondary_color"] as const).map((key, i) => (
              <Field key={key} label={i === 0 ? "Primary colour" : "Secondary colour"}>
                <div className="flex items-center gap-2">
                  <input type="color" value={(form.branding?.[key] as string) ?? (i === 0 ? "#7c3aed" : "#a78bfa")}
                    onChange={(e) => brand(key, e.target.value)} className="h-9 w-12 cursor-pointer rounded-lg border border-gray-300 p-0.5 shadow-sm" />
                  <input value={(form.branding?.[key] as string) ?? ""} onChange={(e) => brand(key, e.target.value)}
                    placeholder={i === 0 ? "#7c3aed" : "#a78bfa"} maxLength={7} className={`font-mono ${inp}`} />
                </div>
              </Field>
            ))}
          </div>
          <Field label="Theme">
            <div className="flex gap-2">
              {THEMES.map(({ value, label }) => (
                <button key={value} onClick={() => f("theme", value)}
                  className={`flex-1 rounded-lg border py-2 text-sm font-medium transition-all ${form.theme === value ? "border-violet-500 bg-violet-50 text-violet-700" : "border-gray-200 text-gray-600 hover:bg-gray-50"}`}>{label}</button>
              ))}
            </div>
          </Field>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Language"><select value={form.language ?? "en"} onChange={(e) => f("language", e.target.value)} className={sel}>{LANGUAGES.map(({ code, label }) => <option key={code} value={code}>{label}</option>)}</select></Field>
            <Field label="Timezone"><select value={form.timezone ?? "Asia/Muscat"} onChange={(e) => f("timezone", e.target.value)} className={sel}>{TIMEZONES.map((tz) => <option key={tz} value={tz}>{tz}</option>)}</select></Field>
          </div>
          {mut.error && <p className="text-sm text-red-500">{(mut.error as Error).message}</p>}
        </div>
      </Card>
    </div>
  );
}

// ── Notifications tab ─────────────────────────────────────────────────

function NotificationsTab() {
  const qc = useQueryClient();
  const { data: settings } = useQuery({ queryKey: ["settings"], queryFn: getSettings });
  const [form, setForm] = useState<Partial<OrgSettings>>({});
  const [saved, setSaved] = useState(false);
  useEffect(() => { if (settings) setForm(settings); }, [settings]);
  const f = (k: keyof OrgSettings, v: unknown) => setForm((p) => ({ ...p, [k]: v }));
  const mut = useMutation({
    mutationFn: () => updateSettings(form),
    onSuccess: (d) => { qc.setQueryData(["settings"], d); setSaved(true); setTimeout(() => setSaved(false), 2500); },
  });
  return (
    <Card title="Notifications" icon={Bell} action={<SaveBtn pending={mut.isPending} saved={saved} onClick={() => mut.mutate()} />}>
      <div className="divide-y divide-gray-100">
        <Toggle checked={form.notifications_enabled ?? true} onChange={(v) => f("notifications_enabled", v)} label="In-app notifications" description="Budget alerts, campaign approvals, system events" />
        <Toggle checked={form.email_notifications_enabled ?? true} onChange={(v) => f("email_notifications_enabled", v)} label="Email notifications" description="Receive key alerts via email" />
      </div>
      <Link href="/notifications" className="mt-4 inline-flex items-center gap-1 text-sm font-medium text-violet-600 hover:underline">
        Fine-tune per-category preferences <ArrowRight size={13} />
      </Link>
    </Card>
  );
}

// ── Security tab ──────────────────────────────────────────────────────

function SecurityTab() {
  const qc = useQueryClient();
  const { data: me } = useQuery({ queryKey: ["me"], queryFn: getMe });
  const [enroll, setEnroll] = useState<{ qr_code_data_url: string; secret: string } | null>(null);
  const [code, setCode] = useState("");
  const [msg, setMsg] = useState<string | null>(null);

  const startEnroll = useMutation({ mutationFn: enrollMfa, onSuccess: (d) => setEnroll(d) });
  const verify = useMutation({
    mutationFn: () => verifyMfa(code),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["me"] }); setEnroll(null); setCode(""); setMsg("Two-factor authentication enabled."); },
  });
  const disable = useMutation({
    mutationFn: () => disableMfa(code),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["me"] }); setCode(""); setMsg("Two-factor authentication disabled."); },
  });
  const reset = useMutation({
    mutationFn: () => requestPasswordReset(me!.email),
    onSuccess: () => setMsg("Password reset link sent to your email."),
  });

  return (
    <div className="space-y-5">
      <Card title="Two-factor authentication" icon={Shield}>
        {me?.mfa_enabled ? (
          <div className="space-y-3">
            <p className="flex items-center gap-2 text-sm text-emerald-600"><Check size={14} /> 2FA is enabled on your account.</p>
            <div className="flex items-end gap-2">
              <Field label="Enter a code to disable"><input value={code} onChange={(e) => setCode(e.target.value)} placeholder="123456" maxLength={8} className={`w-40 ${inp}`} /></Field>
              <button disabled={!code || disable.isPending} onClick={() => disable.mutate()}
                className="inline-flex items-center gap-2 rounded-lg border border-red-200 bg-white px-4 py-2 text-sm font-medium text-red-600 hover:bg-red-50 disabled:opacity-50">
                {disable.isPending ? <Loader2 size={13} className="animate-spin" /> : null} Disable 2FA
              </button>
            </div>
            {disable.error && <p className="text-sm text-red-500">{(disable.error as Error).message}</p>}
          </div>
        ) : !enroll ? (
          <div className="space-y-3">
            <p className="text-sm text-gray-500">Add an authenticator app (TOTP) for an extra layer of security.</p>
            <button disabled={startEnroll.isPending} onClick={() => startEnroll.mutate()} className={btn}>
              {startEnroll.isPending ? <Loader2 size={13} className="animate-spin" /> : <Shield size={13} />} Enable 2FA
            </button>
            {startEnroll.error && <p className="text-sm text-red-500">{(startEnroll.error as Error).message}</p>}
          </div>
        ) : (
          <div className="space-y-4">
            <p className="text-sm text-gray-600">Scan this with your authenticator app, then enter the 6-digit code.</p>
            <div className="flex flex-col items-start gap-3 sm:flex-row sm:items-center">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={enroll.qr_code_data_url} alt="2FA QR code" className="h-40 w-40 rounded-lg border border-gray-200" />
              <div className="text-xs text-gray-400">
                <p className="mb-1">Or enter the secret manually:</p>
                <code className="rounded bg-gray-100 px-2 py-1 font-mono text-gray-700">{enroll.secret}</code>
              </div>
            </div>
            <div className="flex items-end gap-2">
              <Field label="6-digit code"><input value={code} onChange={(e) => setCode(e.target.value)} placeholder="123456" maxLength={8} className={`w-40 ${inp}`} /></Field>
              <button disabled={!code || verify.isPending} onClick={() => verify.mutate()} className={btn}>
                {verify.isPending ? <Loader2 size={13} className="animate-spin" /> : <Check size={13} />} Verify & enable
              </button>
              <button onClick={() => { setEnroll(null); setCode(""); }} className="rounded-lg border border-gray-300 px-3 py-2 text-sm font-medium text-gray-600 hover:bg-gray-50">Cancel</button>
            </div>
            {verify.error && <p className="text-sm text-red-500">{(verify.error as Error).message}</p>}
          </div>
        )}
      </Card>

      <Card title="Password" icon={KeyRound}>
        <div className="flex items-center justify-between">
          <p className="text-sm text-gray-500">We'll email you a secure link to set a new password.</p>
          <button disabled={reset.isPending} onClick={() => reset.mutate()}
            className="inline-flex items-center gap-2 rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50">
            {reset.isPending ? <Loader2 size={13} className="animate-spin" /> : <Mail size={13} />} Send reset link
          </button>
        </div>
      </Card>

      {msg && <div className="rounded-lg border border-emerald-100 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-700">{msg}</div>}
    </div>
  );
}

// ── Page ──────────────────────────────────────────────────────────────

const TABS = [
  { key: "profile", label: "Profile", icon: UserIcon, el: <ProfileTab /> },
  { key: "org", label: "Organisation", icon: Building2, el: <OrganisationTab /> },
  { key: "notifications", label: "Notifications", icon: Bell, el: <NotificationsTab /> },
  { key: "security", label: "Security", icon: Shield, el: <SecurityTab /> },
] as const;

export default function SettingsPage() {
  const [tab, setTab] = useState<(typeof TABS)[number]["key"]>("profile");
  const active = TABS.find((t) => t.key === tab)!;

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div>
        <h2 className="text-base font-semibold text-gray-900">Settings</h2>
        <p className="mt-0.5 text-sm text-gray-400">Manage your profile, organisation, and security.</p>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 overflow-x-auto border-b border-gray-200">
        {TABS.map(({ key, label, icon: Icon }) => (
          <button key={key} onClick={() => setTab(key)}
            className={`flex items-center gap-1.5 border-b-2 px-3 py-2 text-sm font-medium transition-colors ${
              tab === key ? "border-violet-600 text-violet-700" : "border-transparent text-gray-500 hover:text-gray-700"
            }`}>
            <Icon size={14} /> {label}
          </button>
        ))}
      </div>

      {active.el}
    </div>
  );
}
