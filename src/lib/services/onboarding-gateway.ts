import { assertGatewayAllowed } from "../controlled-pilot";
import { getSupabaseAdminClient } from "@/lib/supabase/server";
import { authorizeVenueOnboarding } from "./venue-onboarding";
import { requirePermission } from "./identity";
import { gatewayHealth,gatewayIdPattern,makeGatewayClaim } from "../gateway-enrollment";

async function scope(){
 assertGatewayAllowed();
 const actor=await authorizeVenueOnboarding();
 await requirePermission(actor.actorId,"venue.field.manage","organization",actor.organizationId);
 const db=getSupabaseAdminClient();
 const {data:receipt,error}=await db.from("venue_onboarding_publications").select("venue_id,field_ids").eq("organization_id",actor.organizationId).eq("actor_user_id",actor.actorId).maybeSingle();
 if(error||!receipt)throw new Error("Publish an authorized venue first.");
 const args={p_org:actor.organizationId,p_actor:actor.actorId,p_venue:receipt.venue_id};
 return {db,receipt,args};
}
export async function loadGatewayDashboard(){
 const {db,receipt,args}=await scope();
 const [fields,gateways,candidates,discovery]=await Promise.all([
  db.from("fields").select("id,name").eq("organization_id",args.p_org).eq("venue_id",args.p_venue).in("id",receipt.field_ids).order("name"),
  db.rpc("list_venue_gateways",args),
  db.rpc("list_gateway_inventory_candidates",args),
  db.rpc("list_gateway_discovery",args),
 ]);
 if(fields.error||gateways.error||candidates.error||discovery.error)throw new Error("Gateway dashboard unavailable.");
 return {org:args.p_org,venueId:args.p_venue,fields:fields.data??[],gateways:(gateways.data??[]).map(g=>({...g,health:gatewayHealth(g.status,g.last_seen_at,g.claim_expires_at)})),candidates:candidates.data??[],discovery:discovery.data??[]};
}
export async function startGateway(input:{org:string;venueId:string;fieldId:string;confirmed:boolean}){
 const {db,receipt,args}=await scope();
 if(!input.confirmed||input.org!==args.p_org||input.venueId!==args.p_venue||!gatewayIdPattern.test(input.fieldId)||!receipt.field_ids.includes(input.fieldId))throw new Error("Confirm the authorized field.");
 const {code,hash}=makeGatewayClaim();
 const {data,error}=await db.rpc("start_venue_gateway_enrollment",{...args,p_field:input.fieldId,p_claim_hash:hash});
 if(error||!data)throw new Error("Could not start enrollment. Check if a gateway already exists.");
 // The raw claim is returned only to the authorized operator once. Never log it.
 return {gatewayId:data,claimCode:code};
}
export async function revokeGateway(org:string,venueId:string,gatewayId:string){
 const {db,args}=await scope();
 if(org!==args.p_org||venueId!==args.p_venue||!gatewayIdPattern.test(gatewayId))throw new Error("Gateway unavailable.");
 const {data,error}=await db.rpc("revoke_venue_gateway",{...args,p_gateway:gatewayId});
 if(error||!data)throw new Error("Gateway unavailable.");
}

export async function approveGatewayDiscovery(input:{org:string;venueId:string;gatewayId:string;assetId:string;confirmed:boolean}){
 const {db,args}=await scope();
 if(!input.confirmed||input.org!==args.p_org||input.venueId!==args.p_venue||!gatewayIdPattern.test(input.gatewayId)||!gatewayIdPattern.test(input.assetId))throw new Error("Confirm authorized equipment.");
 const {data,error}=await db.rpc("approve_gateway_discovery",{...args,p_gateway:input.gatewayId,p_asset:input.assetId});
 if(error||!data)throw new Error("Discovery unavailable.");
}
