"use client";

import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Save, Building, Bell, Palette, Globe } from "lucide-react";
import { getSettings, updateSettings, getMyOrg, type OrgSettings } from "@/lib/api";

const TIMEZONES = ["Asia/Muscat","Asia/Dubai","Asia/Riyadh","Asia/Kuwait","Asia/Qatar","Asia/Bahrain","Europe/London","UTC"];
const LANGUAGES = [{code:"en",label:"English"},{code:"ar",label:"Arabic (العربية)"}];
const THEMES = [{value:"dark",label:"Dark"},{value:"light",label:"Light"},{value:"system",label:"System"}];
const inp = "w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-violet-500 focus:outline-none focus:ring-2 focus:ring-violet-500/20";
const sel = "w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-violet-500 focus:outline-none";

function Section({title,icon:Icon,children}:{title:string;icon:React.ElementType;children:React.ReactNode}) {
  return (
    <div className="rounded-xl border border-gray-200 bg-white shadow-sm">
      <div className="flex items-center gap-2.5 border-b border-gray-100 px-5 py-4"><Icon size={15} className="text-gray-400"/><h3 className="text-sm font-semibold text-gray-800">{title}</h3></div>
      <div className="p-5">{children}</div>
    </div>
  );
}

function Toggle({checked,onChange,label,description}:{checked:boolean;onChange:(v:boolean)=>void;label:string;description?:string}) {
  return (
    <div className="flex items-center justify-between py-3">
      <div><p className="text-sm font-medium text-gray-800">{label}</p>{description&&<p className="text-xs text-gray-400">{description}</p>}</div>
      <button onClick={()=>onChange(!checked)} className={`relative h-5 w-9 shrink-0 rounded-full transition-colors ${checked?"bg-violet-600":"bg-gray-200"}`}>
        <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow-sm transition-transform ${checked?"translate-x-4":"translate-x-0.5"}`}/>
      </button>
    </div>
  );
}

export default function SettingsPage() {
  const qc = useQueryClient();
  const {data:settings,isLoading} = useQuery({queryKey:["settings"],queryFn:getSettings});
  const {data:org} = useQuery({queryKey:["org"],queryFn:getMyOrg});
  const [form,setForm] = useState<Partial<OrgSettings>>({});
  const [saved,setSaved] = useState(false);

  useEffect(()=>{if(settings)setForm(settings);},[settings]);

  const mut = useMutation({
    mutationFn:updateSettings,
    onSuccess:(data)=>{qc.setQueryData(["settings"],data);setSaved(true);setTimeout(()=>setSaved(false),2500);},
  });

  const f = (k:keyof OrgSettings,v:unknown)=>setForm((p)=>({...p,[k]:v}));

  if(isLoading) return <div className="space-y-4">{[...Array(3)].map((_,i)=><div key={i} className="h-40 animate-pulse rounded-xl bg-gray-100"/>)}</div>;

  return (
    <div className="max-w-2xl space-y-5">
      <div className="flex items-center justify-between">
        <div><h2 className="text-base font-semibold text-gray-900">Settings</h2><p className="mt-0.5 text-sm text-gray-400">{org?.name}</p></div>
        <button disabled={mut.isPending} onClick={()=>mut.mutate(form)}
          className={`flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold shadow-sm transition-colors disabled:opacity-50 ${saved?"bg-emerald-600 text-white":"bg-violet-600 text-white hover:bg-violet-700"}`}>
          <Save size={13}/>{mut.isPending?"Saving…":saved?"Saved!":"Save Changes"}
        </button>
      </div>

      <Section title="Organisation" icon={Building}>
        <div className="space-y-4">
          <div><label className="mb-1.5 block text-sm font-medium text-gray-700">Organisation name</label><input value={org?.name??""} disabled className={`${inp} cursor-not-allowed bg-gray-50 text-gray-400`}/><p className="mt-1 text-xs text-gray-400">Contact support to change your org name.</p></div>
          <div><label className="mb-1.5 block text-sm font-medium text-gray-700">Slug</label><input value={org?.slug??""} disabled className={`${inp} cursor-not-allowed bg-gray-50 font-mono text-gray-400`}/></div>
        </div>
      </Section>

      <Section title="Appearance" icon={Palette}>
        <div className="space-y-5">
          <div>
            <label className="mb-2 block text-sm font-medium text-gray-700">Theme</label>
            <div className="flex gap-2">
              {THEMES.map(({value,label})=>(
                <button key={value} onClick={()=>f("theme",value)}
                  className={`flex-1 rounded-lg border py-2 text-sm font-medium transition-all ${form.theme===value?"border-violet-500 bg-violet-50 text-violet-700":"border-gray-200 text-gray-600 hover:border-gray-300 hover:bg-gray-50"}`}>
                  {label}
                </button>
              ))}
            </div>
          </div>
          <div>
            <label className="mb-2 block text-sm font-medium text-gray-700">Primary colour</label>
            <div className="flex items-center gap-3">
              <input type="color" value={form.branding?.primary_color??"#7c3aed"}
                onChange={(e)=>f("branding",{...(form.branding??{}),primary_color:e.target.value})}
                className="h-9 w-14 cursor-pointer rounded-lg border border-gray-300 p-0.5 shadow-sm"/>
              <input value={form.branding?.primary_color??"#7c3aed"}
                onChange={(e)=>f("branding",{...(form.branding??{}),primary_color:e.target.value})}
                placeholder="#7c3aed" maxLength={7} className={`w-32 font-mono ${inp}`}/>
            </div>
          </div>
        </div>
      </Section>

      <Section title="Language & Region" icon={Globe}>
        <div className="grid grid-cols-2 gap-4">
          <div><label className="mb-1.5 block text-sm font-medium text-gray-700">Language</label><select value={form.language??"en"} onChange={(e)=>f("language",e.target.value)} className={sel}>{LANGUAGES.map(({code,label})=><option key={code} value={code}>{label}</option>)}</select></div>
          <div><label className="mb-1.5 block text-sm font-medium text-gray-700">Timezone</label><select value={form.timezone??"Asia/Muscat"} onChange={(e)=>f("timezone",e.target.value)} className={sel}>{TIMEZONES.map((tz)=><option key={tz} value={tz}>{tz}</option>)}</select></div>
        </div>
      </Section>

      <Section title="Notifications" icon={Bell}>
        <div className="divide-y divide-gray-100">
          <Toggle checked={form.notifications_enabled??true} onChange={(v)=>f("notifications_enabled",v)} label="In-app notifications" description="Budget alerts, campaign approvals, system events"/>
          <Toggle checked={form.email_notifications_enabled??true} onChange={(v)=>f("email_notifications_enabled",v)} label="Email notifications" description="Receive key alerts via email"/>
        </div>
      </Section>

      {mut.error&&<div className="rounded-lg border border-red-100 bg-red-50 px-4 py-2.5 text-sm text-red-600">{(mut.error as Error).message}</div>}
    </div>
  );
}
