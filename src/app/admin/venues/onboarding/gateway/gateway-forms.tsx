"use client";
import { useActionState } from "react";
import { startGatewayAction,revokeGatewayAction,type EnrollmentResult } from "./actions";
export function EnrollGateway({org,venueId,fields}:{org:string;venueId:string;fields:{id:string;name:string}[]}){
 const [state,action,pending]=useActionState<EnrollmentResult,FormData>(startGatewayAction,{});
 // Keep the one-time code visible even when the parent server page revalidates
 // and removes the now-reserved field from the available list.
 return <div className="rounded-lg border p-4">
 <h2 className="font-bold">Enroll a field gateway</h2>
 {state.claimCode&&state.gatewayId?<div role="status" className="mt-3 rounded border p-3 space-y-2">
 <p className="font-semibold">One-time pairing · expires in 15 minutes</p>
 <p className="text-sm">Transfer privately to the authorized field installer. Do not send in ordinary email, add to photos, or include in logs. This code will not be shown again after reloading.</p>
 <label className="block text-sm">Gateway ID<input readOnly value={state.gatewayId} className="mt-1 block w-full rounded border p-2 font-mono"/></label>
 <label className="block text-sm">Pairing code<input readOnly value={state.claimCode} autoComplete="off" spellCheck={false} className="mt-1 block w-full rounded border p-2 font-mono"/></label>
 </div>:fields.length?<form action={action} className="mt-3 space-y-3">
 <input type="hidden" name="org" value={org}/><input type="hidden" name="venueId" value={venueId}/>
 <label className="block text-sm">Published field<select name="fieldId" required className="mt-1 block w-full rounded border p-2">{fields.map(f=><option key={f.id} value={f.id}>{f.name}</option>)}</select></label>
 <label className="flex gap-2 text-sm"><input type="checkbox" name="confirm" value="yes" required/>I authorize pairing a permanent gateway for this field, for health monitoring only. This does not authorize network scanning or equipment control.</label>
 <button disabled={pending} className="ui-button ui-button-primary min-h-11" type="submit">{pending?"Creating…":"Generate pairing code"}</button>
 </form>:<p className="mt-2 text-sm">No remaining fields available for pairing. Revoke an expired or retired gateway before replacing it.</p>}
 {state.error&&<p role="alert" className="mt-2">{state.error}</p>}
 </div>;
}
export function RevokeGateway({org,venueId,gatewayId}:{org:string;venueId:string;gatewayId:string}){
 const [state,action,pending]=useActionState<{error?:string;saved?:boolean},FormData>(revokeGatewayAction,{});
 return <form action={action} className="mt-3 space-y-2">
 <input type="hidden" name="org" value={org}/><input type="hidden" name="venueId" value={venueId}/><input type="hidden" name="gatewayId" value={gatewayId}/>
 <label className="flex gap-2 text-sm"><input type="checkbox" name="confirm" value="yes" required/>Revoke this gateway&apos;s credentials</label>
 <button disabled={pending} className="ui-button ui-button-secondary min-h-11" type="submit">{pending?"Revoking…":"Revoke gateway"}</button>
 {state.error&&<p role="alert">{state.error}</p>}{state.saved&&<p role="status">Gateway revoked.</p>}
 </form>;
}
