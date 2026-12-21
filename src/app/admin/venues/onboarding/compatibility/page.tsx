import Link from "next/link";
import { loadInventory } from "@/lib/services/onboarding-inventory";
import { discoverCompatibility, type CompatibilityStatus } from "@/lib/venue-compatibility";
export const dynamic="force-dynamic";
const labels:Record<CompatibilityStatus,string>={supported_read_only:"Supported read-only software path",pending_verification:"Pending verification",unavailable:"Unavailable",not_applicable:"Not applicable"};
export default async function CompatibilityPage(){
 const snapshot=await loadInventory().catch(()=>null);
 const result=snapshot?discoverCompatibility({...snapshot,fields:snapshot.fields.map(f=>f.id)}):null;
 const fieldNames=new Map(snapshot?.fields.map(f=>[f.id,f.name])??[]);
 return <section className="mx-auto max-w-5xl px-4 py-8">
  <Link href="/admin/venues/onboarding/inventory" className="text-sm font-bold underline">Back to infrastructure inventory</Link>
  <h1 className="mt-4 text-3xl font-bold">Integration compatibility</h1>
  <p className="mt-2 text-[var(--muted)]">Review existing Townstand integration paths and the checks needed for each asset. Discovery does not connect, configure or control equipment.</p>
  {!result||result.blocked?<p role="alert" className="mt-6">Save and reconcile the authorized inventory and evidence before discovery.</p>:<>
   <p className="mt-6 text-sm">Inventory revision {snapshot?.revision} · Software support is not proof of device compatibility or authorization.</p>
   {result.findings.length===0?<p className="mt-4">No equipment or confirmed absences recorded yet.</p>:<ul className="mt-4 space-y-4">{result.findings.map(f=><li key={f.assetId} className="rounded-lg border p-4">
    <div className="flex flex-wrap items-start justify-between gap-2"><h2 className="font-bold">{f.name} · {f.category}</h2><span className="rounded border px-2 py-1 text-sm">{labels[f.status]}</span></div>
    <p className="mt-2 text-sm">{f.fieldIds.map(id=>fieldNames.get(id)??"Unknown field").join(", ")||"Coverage not assigned"}</p>
    {f.provider&&<p className="mt-2 text-sm font-semibold">{f.provider} · {labels[f.softwarePath]}</p>}
    <p className="mt-2">{f.reason}</p>
    {f.prerequisites.length>0&&<ul className="mt-2 list-disc space-y-1 pl-5 text-sm">{f.prerequisites.map(p=><li key={p}>{p}</li>)}</ul>}
   </li>)}</ul>}
   <Link href="/admin/venues/onboarding/recommendations" className="mt-6 inline-block font-bold underline">Review recommended automations</Link>
  </>}
 </section>;
}
