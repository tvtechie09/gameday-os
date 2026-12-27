import { controlledPilotEnabled } from "../controlled-pilot";
import { getSupabaseAdminClient } from "@/lib/supabase/server";
import { authorizeVenueOnboarding, loadVenueOnboarding } from "./venue-onboarding";
import { loadInventory } from "./onboarding-inventory";
import { loadAutomationPlan } from "./onboarding-automation-plan";
import { requirePermission } from "./identity";
import { reviewPublication } from "../venue-publication";
import { uuid } from "../venue-inventory";

async function context(){
 const scope=await authorizeVenueOnboarding();
 const db=getSupabaseAdminClient();
 const {data:receipt,error}=await db.from("venue_onboarding_publications").select("*").eq("organization_id",scope.organizationId).eq("actor_user_id",scope.actorId).maybeSingle();
 if(error)throw new Error("Publication unavailable.");
 return {scope,db,receipt};
}
export async function loadPublicationReview(){
 const {scope,receipt}=await context();
 if(receipt)return {org:scope.organizationId,receipt,review:null,draftRevision:receipt.draft_revision,inventoryRevision:receipt.inventory_revision,planRevision:receipt.plan_revision,approved:[]};
 const [draft,inventory,plan]=await Promise.all([loadVenueOnboarding(),loadInventory(),loadAutomationPlan()]);
 if(draft.organizationId!==scope.organizationId||inventory.org!==scope.organizationId||plan.org!==scope.organizationId||inventory.currentParentRevision!==draft.revision||plan.parentRevision!==draft.revision||plan.inventoryRevision!==inventory.revision)throw new Error("Draft changed.");
 const approved=plan.result.recommendations.filter(r=>plan.plan.approvedKeys.includes(r.id));
 const review=reviewPublication({draft:draft.draft,revision:draft.revision,duplicates:draft.duplicates,inventory:inventory.inventory,inventoryRevision:inventory.revision,inventoryParentRevision:inventory.parentRevision,inventoryIssues:inventory.issues,planStale:plan.stale,approvedCount:approved.length});
 return {org:scope.organizationId,receipt:null,review,draftRevision:draft.revision,inventoryRevision:inventory.revision,planRevision:plan.revision,approved};
}
export async function publishVenue(input:{org:string;draftRevision:number;inventoryRevision:number;planRevision:number;confirm:boolean}){
 const {scope,db,receipt}=await context();
 if(input.org!==scope.organizationId||!input.confirm)throw new Error("Review required.");
 await requirePermission(scope.actorId,"venue.field.manage","organization",scope.organizationId);
 if(!receipt){
  const review=await loadPublicationReview();
  if(review.org!==scope.organizationId||review.draftRevision!==input.draftRevision||review.inventoryRevision!==input.inventoryRevision||review.planRevision!==input.planRevision||!review.review||review.review.blockers.length)throw new Error("Reconcile and review the current draft.");
 }
 const {data,error}=await db.rpc("publish_onboarded_venue",{p_org:scope.organizationId,p_actor:scope.actorId,p_draft_revision:input.draftRevision,p_inventory_revision:input.inventoryRevision,p_plan_revision:input.planRevision});
 if(error||!data)throw new Error("Publication failed safely. Reload and review.");
 return data;
}
export async function setPublicationVisibility(org:string,venueId:string,enabled:boolean){
 const {scope,db,receipt}=await context();
 if(org!==scope.organizationId||receipt?.venue_id!==venueId)throw new Error("Publication not found.");
 const {error}=await db.rpc("set_onboarded_profile_visibility",{p_org:scope.organizationId,p_actor:scope.actorId,p_venue:venueId,p_enabled:enabled});
 if(error)throw new Error("Could not update profile.");
}
// Anonymous profile projection: the only returned fields are explicitly approved
// visitor data. No session, roster, resource, evidence, or inventory query.
export async function getPublishedFieldProfile(fieldId:string){
 if(!uuid(fieldId))return null;
 const db=getSupabaseAdminClient();
 if(controlledPilotEnabled()){
  const {data:receipt,error}=await db.from("venue_onboarding_publications").select("field_ids").eq("organization_id",process.env.TOWNSTAND_PILOT_ORG_ID!).eq("actor_user_id",process.env.TOWNSTAND_PILOT_ACTOR_ID!).maybeSingle();
  if(error||!receipt?.field_ids.includes(fieldId))return null;
 }
 const {data,error}=await db.rpc("get_onboarded_field_profile",{p_field:fieldId});
 const field=data?.[0];
 if(error||!field)return null;
 return {venueName:field.venue_name,address:field.address,timezone:field.timezone,fieldName:field.field_name,sport:field.sport};
}
