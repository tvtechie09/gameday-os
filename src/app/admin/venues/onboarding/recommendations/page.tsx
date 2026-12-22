import Link from "next/link";
import { loadAutomationPlan } from "@/lib/services/onboarding-automation-plan";
import { reviewRecommendation, savePolicies } from "./actions";
export const dynamic="force-dynamic";
type Snapshot=Awaited<ReturnType<typeof loadAutomationPlan>>;
function RevisionInputs({snapshot:s}:{snapshot:Snapshot}){
 return <><input type="hidden" name="org" value={s.org}/><input type="hidden" name="revision" value={s.revision}/><input type="hidden" name="inventoryRevision" value={s.inventoryRevision}/><input type="hidden" name="parentRevision" value={s.parentRevision}/></>;
}
export default async function RecommendationsPage({searchParams}:{searchParams:Promise<{error?:string;saved?:string}>}){
 const [s,query]=await Promise.all([loadAutomationPlan().catch(()=>null),searchParams]);
 const names=new Map(s?.fields.map(f=>[f.id,f.name])??[]);
 return <section className="mx-auto max-w-5xl px-4 py-8">
 <Link href="/admin/venues/onboarding/compatibility" className="text-sm font-bold underline">Back to integration compatibility</Link>
 <h1 className="mt-4 text-3xl font-bold">Recommended automations</h1>
 <p className="mt-2 text-[var(--muted)]">Review a field-specific plan for Townstand. Approving a recommendation saves your intent, not an installed or active workflow.</p>
 {query.error&&<p role="alert" className="mt-4 rounded border p-3">Could not save. Check permissions, revisions and field policies. A playable window needs both local times and a positive buffer; reload before trying again.</p>}
 {query.saved&&<p role="status" className="mt-4">Draft plan saved. Nothing has been activated.</p>}
 {!s||s.result.blocked?<p role="alert" className="mt-6">Save and reconcile the authorized inventory and evidence first. The isolated staging migration may also be required.</p>:<>
 {s.stale&&<p role="alert" className="mt-4">Inventory changed. Previous approvals are no longer valid; save updated policies before reviewing.</p>}
 <details className="mt-6 rounded-lg border p-4" open={s.stale||s.revision===0}>
 <summary className="cursor-pointer font-bold">Field policies (optional)</summary>
 <p className="mt-2 text-sm">Record operator-confirmed conditions. Leave unknown conditions blank or unknown. Times are local, same-day venue-approved playing hours; they are not calculated from sunset.</p>
 <form action={savePolicies} className="mt-4 space-y-4">
 <RevisionInputs snapshot={s}/>
 {s.fields.map(f=>{
  const p=s.plan.policies.find(p=>p.fieldId===f.id);
  return <fieldset key={f.id} className="rounded border p-3"><legend className="px-1 font-semibold">{f.name}</legend>
  <input type="hidden" name="fieldId" value={f.id}/>
  <div className="grid gap-3 sm:grid-cols-2">
   <label className="text-sm">Environment<select name={"environment:"+f.id} defaultValue={p?.environment??"unknown"} className="mt-1 block w-full rounded border p-2"><option value="unknown">Unknown</option><option value="outdoor">Outdoor</option><option value="indoor">Indoor</option></select></label>
   <label className="text-sm">Trainer coverage<select name={"trainer:"+f.id} defaultValue={p?.trainer??"unknown"} className="mt-1 block w-full rounded border p-2"><option value="unknown">Unknown</option><option value="staffed">Staffed</option><option value="not_staffed">Not staffed</option></select></label>
   <label className="text-sm">Approved start<input type="time" name={"start:"+f.id} defaultValue={p?.windowStart??""} className="mt-1 block w-full rounded border p-2"/></label>
   <label className="text-sm">Approved end<input type="time" name={"end:"+f.id} defaultValue={p?.windowEnd??""} className="mt-1 block w-full rounded border p-2"/></label>
   <label className="text-sm">Buffer (minutes; 0 if no window)<input type="number" min="0" max="180" name={"buffer:"+f.id} defaultValue={p?.bufferMinutes??0} className="mt-1 block w-full rounded border p-2"/></label>
  </div></fieldset>
 })}
 <button type="submit" className="ui-button ui-button-primary min-h-11">Save field policies</button>
 </form></details>
 <h2 className="mt-6 text-xl font-bold">Review plan</h2>
 <p className="mt-1 text-sm">{s.plan.approvedKeys.length} approved for future review · {s.result.recommendations.length} recommendations</p>
 {!s.result.recommendations.length?<p className="mt-4">No matched recommendations yet. You can continue basic onboarding without automations.</p>:<ul className="mt-4 space-y-4">
 {s.result.recommendations.map(r=>{
  const approved=s.plan.approvedKeys.includes(r.id);
  return <li key={r.id} className="rounded-lg border p-4">
   <div className="flex flex-wrap items-start justify-between gap-2"><h3 className="text-lg font-bold">{r.title}</h3><span className="rounded border px-2 py-1 text-sm">{approved?"Plan approved":"Review needed"}</span></div>
   <p className="mt-1 text-sm font-semibold">{r.kind==="marketplace"?"Marketplace template":"Assessment only"} · Activation blocked</p>
   <p className="mt-2 text-sm">{r.fieldIds.map(id=>names.get(id)??"Unknown field").join(", ")}</p>
   <p className="mt-2">{r.reason}</p><p className="mt-2 text-sm"><strong>Effect: </strong>{r.effect}</p>
   <p className="mt-3 text-sm font-semibold">Prerequisites</p>
   <ul className="list-disc space-y-1 pl-5 text-sm">{r.prerequisites.map(p=><li key={p}>{p}</li>)}</ul>
   <form action={reviewRecommendation} className="mt-4"><RevisionInputs snapshot={s}/><input type="hidden" name="key" value={r.id}/><button type="submit" name="decision" value={approved?"withdraw":"approve"} disabled={s.stale} className="ui-button ui-button-secondary min-h-11 disabled:opacity-50">{approved?"Withdraw plan approval":"Approve for future review"}</button></form>
  </li>;
 })}
 </ul>}
 <p className="mt-6 text-sm">Installed workflows are managed separately in the <Link href="/admin/automations/marketplace" className="font-semibold underline">Automation Marketplace</Link>. No draft approval changes existing workflows, active schedules, devices or alerts.</p>
 <Link href="/admin/venues/onboarding/publish" className="mt-6 inline-block font-bold underline">Review and publish venue</Link>
 </>}
 </section>;
}
