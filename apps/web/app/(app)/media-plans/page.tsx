"use client";

import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { Calendar, Plus, ChevronDown, ChevronRight, Search } from "lucide-react";
import { listMediaPlans, listCampaigns, createMediaPlan, approveMediaPlan, addChannel, type MediaPlan, type MediaChannel } from "@/lib/api";

const OBJECTIVES = ["awareness","consideration","conversion","retention"];
const CHANNELS   = ["google_search","google_display","meta","tiktok","linkedin","youtube","ooh","print","tv","radio","other"];
const STATUS: Record<string, string> = { draft:"bg-gray-100 text-gray-600", approved:"bg-emerald-100 text-emerald-700", live:"bg-violet-100 text-violet-700", completed:"bg-gray-100 text-gray-500" };
const inp = "w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 placeholder-gray-400 shadow-sm focus:border-violet-500 focus:outline-none focus:ring-2 focus:ring-violet-500/20";
const sel = "w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-violet-500 focus:outline-none";
const btnP = "rounded-lg bg-violet-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-violet-700 disabled:opacity-50 transition-colors";
const btnS = "rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors";
function fmt(n: string | number, c = "OMR") { return `${c} ${Number(n).toLocaleString()}`; }

function CreateModal({ campaigns, onClose }: { campaigns:{id:string;name:string}[]; onClose:()=>void }) {
  const qc = useQueryClient();
  const [f, setF] = useState({ title:"",objective:"awareness",total_budget:"",currency:"OMR",start_date:"",end_date:"",campaign_id:"" });
  const up = (k: string, v: string) => setF((p) => ({...p,[k]:v}));
  const mut = useMutation({ mutationFn: createMediaPlan, onSuccess:()=>{ qc.invalidateQueries({queryKey:["media-plans"]}); onClose(); }});
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-4 backdrop-blur-sm">
      <div className="w-full max-w-lg rounded-2xl border border-gray-200 bg-white p-6 shadow-xl">
        <h2 className="mb-5 text-base font-semibold text-gray-900">New Media Plan</h2>
        <div className="space-y-4">
          <div><label className="mb-1.5 block text-sm font-medium text-gray-700">Title *</label><input value={f.title} onChange={(e)=>up("title",e.target.value)} placeholder="GCC Q3 Media Plan" className={inp}/></div>
          <div className="grid grid-cols-2 gap-3">
            <div><label className="mb-1.5 block text-sm font-medium text-gray-700">Objective</label><select value={f.objective} onChange={(e)=>up("objective",e.target.value)} className={sel}>{OBJECTIVES.map((o)=><option key={o} value={o}>{o}</option>)}</select></div>
            <div><label className="mb-1.5 block text-sm font-medium text-gray-700">Currency</label><select value={f.currency} onChange={(e)=>up("currency",e.target.value)} className={sel}>{["OMR","AED","SAR","USD"].map((c)=><option key={c}>{c}</option>)}</select></div>
          </div>
          <div><label className="mb-1.5 block text-sm font-medium text-gray-700">Total Budget *</label><input value={f.total_budget} onChange={(e)=>up("total_budget",e.target.value)} type="number" placeholder="100000" className={inp}/></div>
          <div className="grid grid-cols-2 gap-3">
            <div><label className="mb-1.5 block text-sm font-medium text-gray-700">Start Date *</label><input value={f.start_date} onChange={(e)=>up("start_date",e.target.value)} type="date" className={inp}/></div>
            <div><label className="mb-1.5 block text-sm font-medium text-gray-700">End Date *</label><input value={f.end_date} onChange={(e)=>up("end_date",e.target.value)} type="date" className={inp}/></div>
          </div>
          <div><label className="mb-1.5 block text-sm font-medium text-gray-700">Campaign (optional)</label><select value={f.campaign_id} onChange={(e)=>up("campaign_id",e.target.value)} className={sel}><option value="">— None —</option>{campaigns.map((c)=><option key={c.id} value={c.id}>{c.name}</option>)}</select></div>
          {mut.error && <p className="text-sm text-red-500">{(mut.error as Error).message}</p>}
          <div className="flex gap-3 pt-2">
            <button onClick={onClose} className={`flex-1 ${btnS}`}>Cancel</button>
            <button disabled={!f.title||!f.total_budget||!f.start_date||!f.end_date||mut.isPending}
              onClick={()=>mut.mutate({title:f.title,objective:f.objective,total_budget:f.total_budget,currency:f.currency,start_date:f.start_date,end_date:f.end_date,...(f.campaign_id?{campaign_id:f.campaign_id}:{})})}
              className={`flex-1 ${btnP}`}>{mut.isPending?"Creating…":"Create"}</button>
          </div>
        </div>
      </div>
    </div>
  );
}

function AddChannelModal({ planId,remaining,currency,onClose }:{planId:string;remaining:number;currency:string;onClose:()=>void}) {
  const qc = useQueryClient();
  const [channel,setChannel]=useState("meta"); const [budget,setBudget]=useState(""); const [notes,setNotes]=useState("");
  const mut = useMutation({ mutationFn:()=>addChannel(planId,{channel,allocated_budget:budget,...(notes?{notes}:{})}), onSuccess:()=>{qc.invalidateQueries({queryKey:["media-plans"]});onClose();}});
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-4 backdrop-blur-sm">
      <div className="w-full max-w-sm rounded-2xl border border-gray-200 bg-white p-6 shadow-xl">
        <h2 className="mb-1 text-base font-semibold text-gray-900">Add Channel</h2>
        <p className="mb-5 text-sm text-gray-500">Remaining: {fmt(remaining,currency)}</p>
        <div className="space-y-4">
          <div><label className="mb-1.5 block text-sm font-medium text-gray-700">Channel</label><select value={channel} onChange={(e)=>setChannel(e.target.value)} className={sel}>{CHANNELS.map((c)=><option key={c} value={c}>{c.replace("_"," ")}</option>)}</select></div>
          <div><label className="mb-1.5 block text-sm font-medium text-gray-700">Budget ({currency}) *</label><input value={budget} onChange={(e)=>setBudget(e.target.value)} type="number" placeholder="20000" max={remaining} className={inp}/></div>
          <div><label className="mb-1.5 block text-sm font-medium text-gray-700">Notes (optional)</label><input value={notes} onChange={(e)=>setNotes(e.target.value)} placeholder="Q3 awareness push" className={inp}/></div>
          {mut.error && <p className="text-sm text-red-500">{(mut.error as Error).message}</p>}
          <div className="flex gap-3 pt-2">
            <button onClick={onClose} className={`flex-1 ${btnS}`}>Cancel</button>
            <button disabled={!budget||mut.isPending} onClick={()=>mut.mutate()} className={`flex-1 ${btnP}`}>{mut.isPending?"Adding…":"Add"}</button>
          </div>
        </div>
      </div>
    </div>
  );
}

function PlanRow({ plan }:{plan:MediaPlan}) {
  const [open,setOpen]=useState(false); const [addCh,setAddCh]=useState(false);
  const qc = useQueryClient();
  const approve = useMutation({mutationFn:()=>approveMediaPlan(plan.id),onSuccess:()=>qc.invalidateQueries({queryKey:["media-plans"]})});
  const { data:detail } = useQuery({
    queryKey:["media-plan",plan.id],
    queryFn:async()=>{
      const {getToken}=await import("@/lib/api");
      const r=await fetch(`${process.env.NEXT_PUBLIC_API_URL??"http://localhost:8000"}/api/v1/media-plans/${plan.id}`,{headers:{Authorization:`Bearer ${getToken()??""}`}});
      return r.json() as Promise<MediaPlan&{channels?:MediaChannel[]}>;
    },
    enabled:open,
  });
  const total = parseFloat(plan.total_budget);
  const allocated = (detail as (MediaPlan&{channels?:MediaChannel[]})|undefined)?.channels?.reduce((s,c)=>s+parseFloat(c.allocated_budget),0)??0;
  return (
    <>
      {addCh && <AddChannelModal planId={plan.id} remaining={total-allocated} currency={plan.currency} onClose={()=>setAddCh(false)}/>}
      <div className="rounded-xl border border-gray-200 bg-white shadow-sm hover:border-violet-200 transition-colors">
        <div className="flex items-center gap-3 p-4 cursor-pointer" onClick={()=>setOpen(!open)}>
          {open?<ChevronDown size={14} className="text-gray-400"/>:<ChevronRight size={14} className="text-gray-400"/>}
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-3 flex-wrap">
              <span className="font-medium text-gray-900 text-sm">{plan.title}</span>
              <span className={`rounded-full px-2 py-0.5 text-xs font-medium capitalize ${STATUS[plan.status]??"bg-gray-100 text-gray-600"}`}>{plan.status}</span>
              <span className="text-xs text-gray-400 capitalize">{plan.objective}</span>
            </div>
            <div className="mt-1 flex gap-4 text-xs text-gray-400"><span>{fmt(plan.total_budget,plan.currency)}</span><span>{plan.start_date} → {plan.end_date}</span></div>
          </div>
          <div className="flex items-center gap-2" onClick={(e)=>e.stopPropagation()}>
            <Link href={`/media-plans/${plan.id}`} className="inline-flex items-center gap-1 rounded-lg bg-violet-50 px-2.5 py-1 text-xs font-medium text-violet-600 hover:bg-violet-100 transition-colors">
              <Calendar size={11}/> Calendar
            </Link>
            {plan.status==="draft"&&<>
              <button onClick={()=>setAddCh(true)} className="rounded-lg border border-gray-200 px-2.5 py-1 text-xs font-medium text-gray-600 hover:bg-gray-50 transition-colors">+ Channel</button>
              <button disabled={approve.isPending} onClick={()=>approve.mutate()} className="rounded-lg border border-gray-200 px-2.5 py-1 text-xs font-medium text-gray-600 hover:bg-gray-50 disabled:opacity-50 transition-colors">Approve</button>
            </>}
          </div>
        </div>
        {open&&(
          <div className="border-t border-gray-100 px-4 pb-4 pt-3">
            {!detail&&<p className="text-xs text-gray-400">Loading…</p>}
            {detail&&!(detail as MediaPlan&{channels?:MediaChannel[]}).channels?.length&&<p className="text-xs text-gray-400">No channels yet. Click <strong className="text-gray-700">+ Channel</strong>.</p>}
            <div className="space-y-2">
              {(detail as (MediaPlan&{channels?:MediaChannel[]})|undefined)?.channels?.map((ch)=>(
                <div key={ch.id} className="rounded-lg border border-gray-100 bg-gray-50 p-3">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium capitalize text-gray-800">{ch.channel.replace("_"," ")}</span>
                    <span className="text-sm font-semibold text-violet-600">{fmt(ch.allocated_budget,plan.currency)}</span>
                  </div>
                  {ch.notes&&<p className="mt-1 text-xs text-gray-400">{ch.notes}</p>}
                  <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-gray-200">
                    <div className="h-full rounded-full bg-violet-400" style={{width:`${Math.min(100,(parseFloat(ch.allocated_budget)/total)*100)}%`}}/>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </>
  );
}

export default function MediaPlansPage() {
  const [showCreate,setShowCreate]=useState(false); const [search,setSearch]=useState("");
  const {data:plans,isLoading}=useQuery({queryKey:["media-plans"],queryFn:()=>listMediaPlans()});
  const {data:campaigns}=useQuery({queryKey:["campaigns"],queryFn:()=>listCampaigns()});
  const filtered=plans?.filter((p)=>p.title.toLowerCase().includes(search.toLowerCase()));
  const totalBudget=plans?.reduce((s,p)=>s+parseFloat(p.total_budget),0)??0;
  const currency=plans?.[0]?.currency??"OMR";
  return (
    <>
      {showCreate&&<CreateModal campaigns={campaigns??[]} onClose={()=>setShowCreate(false)}/>}
      <div className="space-y-5">
        <div className="flex items-center justify-between">
          <div><h2 className="text-base font-semibold text-gray-900">Media Plans</h2><p className="mt-0.5 text-sm text-gray-400">{plans?.length??0} plans · {fmt(totalBudget,currency)} planned</p></div>
          <button onClick={()=>setShowCreate(true)} className={`flex items-center gap-2 ${btnP}`}><Plus size={14}/>New Plan</button>
        </div>
        <div className="relative"><Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"/>
          <input value={search} onChange={(e)=>setSearch(e.target.value)} placeholder="Search plans…"
            className="w-full rounded-lg border border-gray-300 bg-white py-2 pl-9 pr-4 text-sm text-gray-900 placeholder-gray-400 shadow-sm focus:border-violet-500 focus:outline-none focus:ring-2 focus:ring-violet-500/20"/>
        </div>
        {isLoading&&<div className="space-y-3">{[...Array(3)].map((_,i)=><div key={i} className="h-20 animate-pulse rounded-xl bg-gray-100"/>)}</div>}
        {!isLoading&&filtered?.length===0&&(
          <div className="flex flex-col items-center gap-3 rounded-xl border-2 border-dashed border-gray-200 py-24">
            <Calendar size={28} className="text-gray-300"/><p className="text-sm text-gray-400">{search?"No plans match.":"No media plans yet."}</p>
            {!search&&<button onClick={()=>setShowCreate(true)} className={btnP}>Create your first plan</button>}
          </div>
        )}
        {filtered&&filtered.length>0&&<div className="space-y-3">{filtered.map((p)=><PlanRow key={p.id} plan={p}/>)}</div>}
      </div>
    </>
  );
}
