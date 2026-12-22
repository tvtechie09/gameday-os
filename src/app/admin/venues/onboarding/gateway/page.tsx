import Link from "next/link";
import { loadGatewayDashboard } from "@/lib/services/onboarding-gateway";
import { EnrollGateway,RevokeGateway } from "./gateway-forms";
export const dynamic="force-dynamic";
const label:Record<string,string>={reporting:"Reporting",offline:"Offline / stale",awaiting_heartbeat:"Paired · awaiting heartbeat",awaiting_pairing:"Awaiting pairing",pairing_expired:"Pairing expired",revoked:"Revoked",unknown:"Unknown"};
export default async function GatewayPage(){
 const s=await loadGatewayDashboard().catch(()=>null);
 return <section className="mx-auto max-w-5xl px-4 py-8">
 <Link href="/admin/venues/onboarding/publish" className="text-sm font-bold underline">Back to published venue</Link>
 <h1 className="mt-4 text-3xl font-bold">Optional field gateways</h1>
 <p className="mt-2 text-[var(--muted)]">A gateway is optional. Enrollment establishes health monitoring only; your venue can operate without it.</p>
 {!s?<p role="alert" className="mt-6">An authorized published venue and isolated staging migration are required.</p>:<div className="mt-6 space-y-6">
 <EnrollGateway org={s.org} venueId={s.venueId} fields={s.fields.filter(f=>!s.gateways.some(g=>g.field_id===f.id&&g.status!=="revoked"))}/>
 <div><h2 className="text-xl font-bold">Field health</h2><p className="mt-1 text-sm">Reporting means a gateway heartbeat was received in the last two minutes, not proof of connected equipment. Reload to refresh.</p>
 <ul className="mt-3 space-y-3">{s.fields.map(f=>{
 const gateways=s.gateways.filter(g=>g.field_id===f.id);const current=gateways.find(g=>g.status!=="revoked");const candidates=s.candidates.filter(c=>c.field_id===f.id);
 return <li key={f.id} className="rounded-lg border p-4"><div className="flex flex-wrap gap-2 justify-between"><h3 className="font-bold">{f.name}</h3><span className="text-sm rounded border px-2 py-1">{current?label[current.health]:"No gateway"}</span></div>
 {current&&<><p className="mt-2 text-sm">Gateway ID: {current.id}</p><p className="text-sm">Last heartbeat: {current.last_seen_at??"None"} · Reported transport: {current.transport??"Unknown"} · Agent version: {current.agent_version??"Unknown"}</p><RevokeGateway key={current.id} org={s.org} venueId={s.venueId} gatewayId={current.id}/></>}
 {gateways.some(g=>g.status==="revoked")&&<p className="mt-2 text-sm">{gateways.filter(g=>g.status==="revoked").length} previous gateway(s) revoked</p>}
 <details className="mt-3"><summary className="cursor-pointer text-sm font-semibold">Recorded equipment candidates ({candidates.length})</summary><p className="mt-2 text-sm">From reviewed inventory only. No network search, vendor permission or integration approval is inferred.</p><ul className="list-disc pl-5 text-sm">{candidates.map(c=><li key={c.asset_id}>{c.asset_name} · {c.category}{c.manufacturer?" · "+c.manufacturer:""}{c.model?" "+c.model:""} — verification required</li>)}</ul></details>
 </li>;})}</ul></div>
 </div>}
 </section>;
}
