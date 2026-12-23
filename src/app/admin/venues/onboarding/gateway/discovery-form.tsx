"use client";
import { useActionState } from "react";
import { approveDiscoveryAction } from "./actions";
export function ApproveDiscovery({org,venueId,gatewayId,assetId}:{org:string;venueId:string;gatewayId:string;assetId:string}){
 const [state,action,pending]=useActionState<{error?:string;saved?:boolean},FormData>(approveDiscoveryAction,{});
 return <form action={action} className="mt-2 space-y-2">
 <input type="hidden" name="org" value={org}/><input type="hidden" name="venueId" value={venueId}/><input type="hidden" name="gatewayId" value={gatewayId}/><input type="hidden" name="assetId" value={assetId}/>
 <label className="flex gap-2 text-sm"><input type="checkbox" name="confirm" value="yes" required/>I have the equipment owner&apos;s permission for one read-only TCP connectivity check to an exact private endpoint selected locally by the installer.</label>
 <button type="submit" disabled={pending} className="ui-button ui-button-secondary min-h-11">{pending?"Approving…":"Approve 10-minute check"}</button>
 {state.error&&<p role="alert">{state.error}</p>}{state.saved&&<p role="status">Approved. See the job ID above.</p>}
 </form>;
}
