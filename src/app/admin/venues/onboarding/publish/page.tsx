import Link from "next/link";
import { controlledPilotEnabled } from "@/lib/controlled-pilot";
import { FieldQrCode } from "@/components/field-qr-code";
import { getPublicAppUrl,publicAppUrlPointsToLocalhost } from "@/lib/public-url";
import { loadPublicationReview } from "@/lib/services/onboarding-publication";
import { publishAction,visibilityAction } from "./actions";
export const dynamic="force-dynamic";
export default async function PublishPage({searchParams}:{searchParams:Promise<{error?:string;saved?:string}>}){
 const [s,q]=await Promise.all([loadPublicationReview().catch(()=>null),searchParams]);
 return <section className="mx-auto max-w-5xl px-4 py-8">
 <Link href="/admin/venues/onboarding" className="text-sm font-bold underline">Back to venue onboarding</Link>
 <h1 className="mt-4 text-3xl font-bold">Publish digital venue</h1>
 {q.error&&<p role="alert" className="mt-4 rounded border p-3">Unable to complete the action. Reload and review the current draft and permissions.</p>}
 {q.saved&&<p role="status" className="mt-4">Publication updated.</p>}
 {!s?<p role="alert" className="mt-6">Save an authorized venue draft first. Isolated staging migrations may be required.</p>:s.receipt?<div className="mt-6 space-y-4">
 <h2 className="text-xl font-bold">Venue published</h2><p>Canonical venue and fields created. Field status starts closed until an authorized venue operator verifies availability. No schedules or integrations were activated.</p>
 <Link className="font-bold underline" href="/admin/venues">Manage venues</Link>{" · "}<Link className="font-bold underline" href="/admin/fields">Manage fields</Link>{" · "}{controlledPilotEnabled()?<span>Software-only pilot — gateway disabled</span>:<Link className="font-bold underline" href="/admin/venues/onboarding/gateway">Optional gateway enrollment</Link>}
 <form action={visibilityAction} className="rounded-lg border p-4"><input type="hidden" name="org" value={s.org}/><input type="hidden" name="venueId" value={s.receipt.venue_id}/>
 <p>The limited QR visitor profiles are {s.receipt.public_enabled?"visible":"withdrawn"}. This does not change canonical venue management or existing public pages.</p>
 <button className="ui-button ui-button-secondary mt-3 min-h-11" name="visibility" value={s.receipt.public_enabled?"hide":"show"}>{s.receipt.public_enabled?"Withdraw QR profiles":"Restore QR profiles"}</button></form>
 {publicAppUrlPointsToLocalhost()&&<p role="alert">QR origin is localhost. Configure the deployed public URL before printing.</p>}
 <div className="grid gap-4 sm:grid-cols-2">{s.receipt.field_ids.map((id,i)=>{const url=getPublicAppUrl()+"/venue-profile/"+id;return <article className="rounded-lg border p-4" key={id}><h3 className="font-bold">Field {i+1} · visitor QR</h3><div className="mt-3 w-fit"><FieldQrCode value={url} size={180}/></div><Link href={"/venue-profile/"+id} className="mt-3 inline-block underline">Open visitor profile</Link></article>;})}</div>
 <p>Any reviewed marketplace recommendations still require a separately authorized installation with canonical targets, verified prerequisites and a safe test. <Link href="/admin/automations/marketplace" className="font-semibold underline">Open marketplace</Link>.</p>
 </div>:s.review&&<div className="mt-6 space-y-4">
 <p>Only the information below will be published to venue and visitor profiles. Private equipment evidence, descriptions, maps, notes and credentials stay private.</p>
 <div className="rounded-lg border p-4"><h2 className="text-xl font-bold">{s.review.publicProfile.name||"Unnamed venue"}</h2><p>{s.review.publicProfile.address}</p><p>{s.review.publicProfile.timezone}</p><ul className="mt-3 list-disc pl-5">{s.review.publicProfile.fields.map(f=><li key={f.id}>{f.name} · {f.sport}</li>)}</ul></div>
 <p>{s.review.eligibleAssetIds.length} individually identified asset records will enter the private inventory. No device integration or control is enabled.</p>
 {s.review.exceptions.length>0&&<ul className="list-disc pl-5">{s.review.exceptions.map(e=><li key={e}>{e}</li>)}</ul>}
 {s.approved.length>0&&<div><h2 className="font-bold">Approved plans (not activated)</h2><ul className="list-disc pl-5">{s.approved.map(r=><li key={r.id}>{r.title} — {r.fieldIds.length} field(s)</li>)}</ul></div>}
 {s.review.blockers.length>0?<ul role="alert" className="list-disc rounded border p-4 pl-8">{s.review.blockers.map(b=><li key={b}>{b}</li>)}</ul>:<form action={publishAction} className="rounded-lg border p-4">
 <input type="hidden" name="org" value={s.org}/><input type="hidden" name="draftRevision" value={s.draftRevision}/><input type="hidden" name="inventoryRevision" value={s.inventoryRevision}/><input type="hidden" name="planRevision" value={s.planRevision}/>
 <label className="flex items-start gap-2"><input type="checkbox" name="confirm" value="yes" required className="mt-1"/>I approve these public venue and field details and confirm I am creating a new venue. Fields will start closed; no automation will run.</label>
 <button className="ui-button ui-button-primary mt-4 min-h-11" type="submit">Publish new venue</button></form>}
 </div>}
 </section>;
}
