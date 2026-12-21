import { getSupabaseAdminClient } from "@/lib/supabase/server";
import { authorizeVenueOnboarding, loadVenueOnboarding } from "./venue-onboarding";
import { listEvidence } from "./onboarding-evidence";
import { safelyLogAudit } from "./identity";
import { emptyInventory, parseInventory, inventoryIssues, type InventoryDraft, type ConfirmedObservation } from "../venue-inventory";
import type { Json } from "@/lib/supabase/types";
async function context(expectedOrg?:string){
 const scope=await authorizeVenueOnboarding();
 if(expectedOrg!==undefined&&scope.organizationId!==expectedOrg)throw new Error("Organization changed.");
 const snapshot=await loadVenueOnboarding();
 if(snapshot.organizationId!==scope.organizationId||!snapshot.revision)throw new Error("Save a venue draft first.");
 const evidence=await listEvidence();
 const observations:ConfirmedObservation[]=evidence.records
 .filter(r=>Date.parse(r.expiresAt)>Date.now()&&r.state!=="processing")
 .flatMap(r=>r.review.flatMap((finding,index)=>finding.decision==="confirmed"?[{ref:{id:r.id,revision:r.revision,index},fieldId:r.fieldId,finding}]:[]));
 return {...scope,snapshot,observations,db:getSupabaseAdminClient()};
}
export type InventorySnapshot={inventory:InventoryDraft;revision:number;parentRevision:number;currentParentRevision:number;org:string;fields:{id:string;name:string;sport:string}[];observations:ConfirmedObservation[];issues:string[]};
export async function loadInventory():Promise<InventorySnapshot>{
 const {db,organizationId,actorId,snapshot,observations}=await context();
 const {data,error}=await db.from("venue_onboarding_inventory").select("payload,revision,parent_revision").eq("organization_id",organizationId).eq("actor_user_id",actorId).maybeSingle();
 if(error)throw new Error("Inventory draft unavailable.");
 const inventory=data?parseInventory(data.payload):emptyInventory;
 return {inventory,revision:data?.revision??0,parentRevision:data?.parent_revision??snapshot.revision,currentParentRevision:snapshot.revision,org:organizationId,fields:snapshot.draft.fields,observations,issues:inventoryIssues(inventory,snapshot.draft.fields.map(f=>f.id),observations)};
}
export async function saveInventory(input:unknown,revision:number,parentRevision:number,expectedOrg:string){
 const {db,organizationId,actorId,snapshot,observations}=await context(expectedOrg);
 if(!Number.isSafeInteger(revision)||revision<0||revision>=2147483646||parentRevision!==snapshot.revision)throw new Error("Venue draft changed. Reload and reconcile.");
 const inventory=parseInventory(input);const issues=inventoryIssues(inventory,snapshot.draft.fields.map(f=>f.id),observations);
 if(issues.length)return {error:issues.join(" ")};
 const payload=inventory as unknown as Json;
 const result=revision===0
 ?await db.from("venue_onboarding_inventory").insert({organization_id:organizationId,actor_user_id:actorId,parent_revision:parentRevision,payload}).select("revision").single()
 :await db.from("venue_onboarding_inventory").update({payload,parent_revision:parentRevision,revision:revision+1,updated_at:new Date().toISOString()}).eq("organization_id",organizationId).eq("actor_user_id",actorId).eq("revision",revision).select("revision").maybeSingle();
 if(result.error||!result.data)throw new Error("Inventory draft changed or could not be saved.");
 await safelyLogAudit({action:"venue.onboarding.inventory.saved",actorUserId:actorId,scopeType:"organization",scopeId:organizationId,resourceType:"venue_onboarding_inventory",metadata:{assetCount:inventory.assets.length,zoneCount:inventory.zones.length}});
 return {revision:result.data.revision,inventory};
}
