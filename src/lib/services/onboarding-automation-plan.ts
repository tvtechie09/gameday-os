import { getSupabaseAdminClient } from "@/lib/supabase/server";
import type { Json } from "@/lib/supabase/types";
import { authorizeVenueOnboarding } from "./venue-onboarding";
import { loadInventory } from "./onboarding-inventory";
import { requirePermission, safelyLogAudit } from "./identity";
import { emptyPlan, parsePlan, parsePolicies, planDecision, recommendAutomations, type RecommendationPlan } from "../venue-automation-recommendations";

async function context(){
 const scope=await authorizeVenueOnboarding();
 const snapshot=await loadInventory();
 if(snapshot.org!==scope.organizationId)throw new Error("Organization changed.");
 const db=getSupabaseAdminClient();
 const {data,error}=await db.from("venue_onboarding_automation_plans").select("payload,revision,inventory_revision,parent_revision").eq("organization_id",scope.organizationId).eq("actor_user_id",scope.actorId).maybeSingle();
 if(error)throw new Error("Automation plan unavailable.");
 const fields=snapshot.fields.map(f=>f.id);
 const stale=Boolean(data&&(data.inventory_revision!==snapshot.revision||data.parent_revision!==snapshot.currentParentRevision));
 const plan=data&&!stale?parsePlan(data.payload,fields):emptyPlan;
 const result=recommendAutomations({...snapshot,fields},plan.policies);
 // Blocked or changed inventory must never surface an approved plan.
 const keys=new Set(result.recommendations.map(r=>r.id));
 const effective={...plan,approvedKeys:result.blocked?[]:plan.approvedKeys.filter(k=>keys.has(k))};
 return {scope,snapshot,db,fields,stale,plan:effective,result,revision:data?.revision??0};
}
export async function loadAutomationPlan(){
 const {snapshot,stale,plan,result,revision}=await context();
 return {org:snapshot.org,fields:snapshot.fields,inventoryRevision:snapshot.revision,parentRevision:snapshot.currentParentRevision,stale,plan,result,revision};
}
export async function saveAutomationPlan(input:{org:string;inventoryRevision:number;parentRevision:number;revision:number;change:{type:"policies";policies:unknown}|{type:"decision";key:string;approve:boolean}}){
 const c=await context();
 const {scope,snapshot,db,fields,plan,result,revision}=c;
 if(scope.organizationId!==input.org||snapshot.revision!==input.inventoryRevision||snapshot.currentParentRevision!==input.parentRevision||revision!==input.revision||result.blocked||!Number.isSafeInteger(revision)||revision>=2147483646)throw new Error("Draft changed or is not eligible. Reload.");
 let next:RecommendationPlan;
 if(input.change.type==="policies"){
  const policies=parsePolicies(input.change.policies,fields);
  // A changed policy always invalidates prior review intentions.
  next={policies,approvedKeys:JSON.stringify(policies)===JSON.stringify(plan.policies)?plan.approvedKeys:[]};
 }else if(input.change.type==="decision"&&typeof input.change.key==="string"&&typeof input.change.approve==="boolean"){
  // Approving a plan is distinct from installing. Still demand the existing
  // marketplace management permission; the actual installation must check it again.
  await requirePermission(scope.actorId,"automation.workflows.manage","organization",scope.organizationId);
  await requirePermission(scope.actorId,"automation.templates.install","organization",scope.organizationId);
  if(c.stale)throw new Error("Save current field policies before reviewing.");
  next=planDecision(plan,result.recommendations,input.change.key,input.change.approve);
 }else throw new Error("Invalid plan change.");
 if(revision>0&&!c.stale&&JSON.stringify(next)===JSON.stringify(plan))return {revision};
 const payload=next as unknown as Json;
 const values={payload,inventory_revision:snapshot.revision,parent_revision:snapshot.currentParentRevision};
 const saved=revision===0
  ?await db.from("venue_onboarding_automation_plans").insert({...values,organization_id:scope.organizationId,actor_user_id:scope.actorId}).select("revision").single()
  :await db.from("venue_onboarding_automation_plans").update({...values,revision:revision+1,updated_at:new Date().toISOString()}).eq("organization_id",scope.organizationId).eq("actor_user_id",scope.actorId).eq("revision",revision).select("revision").maybeSingle();
 if(saved.error||!saved.data)throw new Error("Plan changed or could not be saved.");
 await safelyLogAudit({action:input.change.type==="policies"?"venue.onboarding.automation.policies_saved":input.change.approve?"venue.onboarding.automation.plan_approved":"venue.onboarding.automation.plan_withdrawn",actorUserId:scope.actorId,scopeType:"organization",scopeId:scope.organizationId,resourceType:"venue_onboarding_automation_plan",metadata:{inventoryRevision:snapshot.revision,parentRevision:snapshot.currentParentRevision,planRevision:saved.data.revision,recommendation:input.change.type==="decision"?input.change.key:null}});
 return {revision:saved.data.revision};
}
