"use client";
import { useState } from "react";
import { EQUIPMENT_CATEGORIES, type EquipmentCategory } from "@/lib/equipment-evidence";
import { activationBlockers, evidenceKey, fieldCoverage, fromObservation, inventoryIssues, type InventoryAsset } from "@/lib/venue-inventory";
import type { InventorySnapshot } from "@/lib/services/onboarding-inventory";
import { saveInventoryAction } from "./actions";
const input="min-h-11 w-full rounded-lg border border-[var(--line)] bg-white px-3 py-2";
const button="min-h-11 rounded-lg border px-3 py-2 font-semibold disabled:opacity-50";
const toggle=(ids:string[],id:string)=>ids.includes(id)?ids.filter(x=>x!==id):[...ids,id];
const fresh=():InventoryAsset=>({id:crypto.randomUUID(),name:"",category:"unknown",manufacturer:"",model:"",quantity:1,presence:"unknown",operation:"unverified",ownership:"unknown",lifecycle:"current",fieldIds:[],zoneIds:[],venueWide:false,source:null,replacesId:null});
export function InventoryForm({initial}:{initial:InventorySnapshot}){
 const [draft,setDraft]=useState(initial.inventory),[revision,setRevision]=useState(initial.revision),[section,setSection]=useState<"equipment"|"zones"|"coverage">("equipment");
 const [busy,setBusy]=useState(false),[message,setMessage]=useState(""),[dirty,setDirty]=useState(initial.parentRevision!==initial.currentParentRevision);
 const [field,setField]=useState(initial.fields[0]?.id??"");
 const fields=initial.fields.map(f=>f.id);const issues=inventoryIssues(draft,fields,initial.observations);
 const change=(fn:(d:typeof draft)=>typeof draft)=>{setDraft(fn);setDirty(true);setMessage("");};
 const edit=(id:string,patch:Partial<InventoryAsset>)=>change(d=>({...d,assets:d.assets.map(a=>a.id===id?{...a,...patch}:a)}));
 async function save(){
  if(issues.length)return;setBusy(true);
  try{const result=await saveInventoryAction(draft,revision,initial.currentParentRevision,initial.org);
   if("revision" in result&&result.revision!==undefined&&result.inventory){setRevision(result.revision);setDraft(result.inventory);setDirty(false);setMessage("Private inventory saved.");}
   else setMessage(result.error??"Unable to save.");
  }catch{setMessage("Unable to save inventory.");}finally{setBusy(false);}
 }
 return <div className="mt-6 grid gap-4">
 <div className="grid grid-cols-3 gap-2">{(["equipment","zones","coverage"] as const).map(s=><button key={s} aria-pressed={section===s} onClick={()=>setSection(s)} className={button+(section===s?" bg-[var(--accent)] text-white":"")}>{s==="equipment"?"Equipment":s==="zones"?"Shared zones":"Field coverage"}</button>)}</div>
 <fieldset disabled={busy} className="grid gap-4">
 {issues.some(i=>i.includes("removed field")||i.includes("saved fields")||i.includes("absence assessment"))&&<button className={button} onClick={()=>{if(window.confirm("Remove references to fields or zones no longer in the saved venue draft?"))change(d=>({...d,zones:d.zones.map(z=>({...z,fieldIds:z.fieldIds.filter(id=>fields.includes(id))})),assets:d.assets.map(a=>({...a,fieldIds:a.fieldIds.filter(id=>fields.includes(id)),zoneIds:a.zoneIds.filter(id=>d.zones.some(z=>z.id===id))})),absences:d.absences.filter(a=>fields.includes(a.fieldId))}));}}>Remove outdated field links</button>}
 {section==="equipment"&&<>
 <div className="flex flex-wrap gap-2"><button className={button} disabled={draft.assets.length>=200} onClick={()=>change(d=>({...d,assets:[...d.assets,fresh()]}))}>Add equipment manually</button></div>
 {initial.observations.filter(o=>!draft.assets.some(a=>a.source&&evidenceKey(a.source)===evidenceKey(o.ref))).map(o=><div key={evidenceKey(o.ref)} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3">
 <span>Confirmed observation: {o.finding.category} · {o.finding.manufacturer??"Unknown brand"} · {o.finding.count??"Unknown count"}</span>
 <button className={button} disabled={draft.assets.length>=200} onClick={()=>change(d=>({...d,assets:[...d.assets,fromObservation(o,crypto.randomUUID())]}))}>Import observation</button></div>)}
 {draft.assets.map(a=><div key={a.id} className="grid gap-3 rounded-xl border bg-[var(--panel)] p-4">
 <div className="grid gap-3 sm:grid-cols-2">
 <label>Name<input className={input} maxLength={120} value={a.name} onChange={e=>edit(a.id,{name:e.target.value})}/></label>
 <label>Category<select className={input} value={a.category} onChange={e=>edit(a.id,{category:e.target.value as EquipmentCategory})}>{EQUIPMENT_CATEGORIES.map(c=><option key={c}>{c}</option>)}</select></label>
 <label>Manufacturer<input className={input} maxLength={120} value={a.manufacturer} onChange={e=>edit(a.id,{manufacturer:e.target.value})}/></label>
 <label>Model<input className={input} maxLength={120} value={a.model} onChange={e=>edit(a.id,{model:e.target.value})}/></label>
 <label>Observed quantity<input className={input} type="number" min={1} max={100} value={a.quantity??""} onChange={e=>edit(a.id,{quantity:e.target.value?Number(e.target.value):null})}/></label>
 <label>Presence<select className={input} value={a.presence} onChange={e=>edit(a.id,{presence:e.target.value as InventoryAsset["presence"],...(e.target.value==="unknown"?{operation:"unverified" as const}:{})})}><option>unknown</option><option>present</option></select></label>
 <label>Operational state<select className={input} value={a.operation} disabled={a.presence==="unknown"} onChange={e=>edit(a.id,{operation:e.target.value as InventoryAsset["operation"]})}>{["unverified","working","offline","degraded"].map(x=><option key={x}>{x}</option>)}</select></label>
 <label>Ownership<select className={input} value={a.ownership} onChange={e=>edit(a.id,{ownership:e.target.value as InventoryAsset["ownership"]})}>{["unknown","venue","third_party"].map(x=><option key={x}>{x}</option>)}</select></label>
 <label>Lifecycle<select className={input} value={a.lifecycle} onChange={e=>edit(a.id,{lifecycle:e.target.value as InventoryAsset["lifecycle"]})}><option>current</option><option>retired</option></select></label>
 <label>Replaces retired equipment<select className={input} value={a.replacesId??""} onChange={e=>edit(a.id,{replacesId:e.target.value||null})}><option value="">None</option>{draft.assets.filter(x=>x.id!==a.id&&x.lifecycle==="retired"&&x.category===a.category).map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></label></div>
 <p className="text-sm">Integration authorization: not verified. Connection: not configured.</p>
 <label className="flex gap-2"><input type="checkbox" checked={a.venueWide} onChange={e=>edit(a.id,{venueWide:e.target.checked,fieldIds:[],zoneIds:[]})}/>Venue-wide coverage</label>
 {!a.venueWide&&<div className="grid gap-2"><p className="font-semibold">Fields served</p>{initial.fields.map(f=><label key={f.id} className="flex gap-2"><input type="checkbox" checked={a.fieldIds.includes(f.id)} onChange={()=>edit(a.id,{fieldIds:toggle(a.fieldIds,f.id)})}/>{f.name}</label>)}<p className="font-semibold">Shared zones served</p>{draft.zones.map(z=><label key={z.id} className="flex gap-2"><input type="checkbox" checked={a.zoneIds.includes(z.id)} onChange={()=>edit(a.id,{zoneIds:toggle(a.zoneIds,z.id)})}/>{z.name||"Unnamed zone"}</label>)}</div>}
 {a.source&&<button className={button} onClick={()=>{if(window.confirm("Detach evidence link and treat this as a manual observation?"))edit(a.id,{source:null,presence:"unknown",operation:"unverified"});}}>Detach observation (reverify manually)</button>}
 <button className={button} onClick={()=>{if(window.confirm("Remove this draft equipment record?"))change(d=>({...d,assets:d.assets.filter(x=>x.id!==a.id).map(x=>x.replacesId===a.id?{...x,replacesId:null}:x)}));}}>Remove draft record</button>
 </div>)}</>}
 {section==="zones"&&<>
 <button className={button} disabled={draft.zones.length>=50} onClick={()=>change(d=>({...d,zones:[...d.zones,{id:crypto.randomUUID(),name:"",fieldIds:[]}]}))}>Add shared zone</button>
 {draft.zones.map(z=><div key={z.id} className="grid gap-3 rounded-lg border p-4"><label>Zone name<input className={input} maxLength={100} value={z.name} onChange={e=>change(d=>({...d,zones:d.zones.map(x=>x.id===z.id?{...x,name:e.target.value}:x)}))}/></label>
 {initial.fields.map(f=><label key={f.id} className="flex gap-2"><input type="checkbox" checked={z.fieldIds.includes(f.id)} onChange={()=>change(d=>({...d,zones:d.zones.map(x=>x.id===z.id?{...x,fieldIds:toggle(x.fieldIds,f.id)}:x)}))}/>{f.name}</label>)}
 <button className={button} onClick={()=>{if(window.confirm("Remove this zone and its coverage links?"))change(d=>({...d,zones:d.zones.filter(x=>x.id!==z.id),assets:d.assets.map(x=>({...x,zoneIds:x.zoneIds.filter(id=>id!==z.id)}))}));}}>Remove zone</button></div>)}</>}
 {section==="coverage"&&<>
 <label>Field<select className={input} value={field} onChange={e=>setField(e.target.value)}>{initial.fields.map(f=><option value={f.id} key={f.id}>{f.name}</option>)}</select></label>
 <p className="text-sm">Unknown is the default. Explicitly record absence only after checking the field. Presence does not mean operational or authorized.</p>
 {field&&EQUIPMENT_CATEGORIES.filter(c=>c!=="unknown").map(c=>{const state=fieldCoverage(draft,field,c,fields);const absent=draft.absences.some(a=>a.fieldId===field&&a.category===c);return <div key={c} className="flex flex-wrap items-center justify-between gap-2 rounded border p-3"><span>{c} · <strong>{state}</strong></span><button className={button} disabled={state==="present"} onClick={()=>change(d=>({...d,absences:absent?d.absences.filter(a=>a.fieldId!==field||a.category!==c):[...d.absences,{fieldId:field,category:c}]}))}>{absent?"Clear absence":"Confirm absent"}</button></div>;})}
 </>}
 </fieldset>
 {issues.length>0&&<ul role="alert" className="list-disc pl-5 text-sm text-red-800">{issues.map(i=><li key={i}>{i}</li>)}</ul>}
 {activationBlockers(draft).length>0&&<p className="text-sm">Grouped or unverified observations must be resolved before canonical asset activation.</p>}
 <p aria-live="polite" className="text-sm">{message||(dirty?"Unsaved changes or venue draft changed":"Inventory draft")}</p>
 <button className="min-h-11 rounded-lg bg-[var(--accent)] font-bold text-white disabled:opacity-50" disabled={busy||issues.length>0} onClick={save}>{busy?"Saving…":"Save private inventory"}</button>
 </div>;
}
