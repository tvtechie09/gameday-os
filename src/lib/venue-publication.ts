import { reviewIssues, type OnboardingDraft } from "./venue-onboarding.ts";
import { coveredFields, type InventoryDraft } from "./venue-inventory.ts";
export type PublicationReview={blockers:string[];exceptions:string[];publicProfile:{name:string;address:string;timezone:string;fields:{id:string;name:string;sport:string}[]};eligibleAssetIds:string[]};
export function reviewPublication(input:{draft:OnboardingDraft;revision:number;duplicates:readonly unknown[];inventory:InventoryDraft;inventoryRevision:number;inventoryParentRevision:number;inventoryIssues:readonly string[];planStale:boolean;approvedCount:number}):PublicationReview{
 const blockers=reviewIssues(input.draft);
 if(input.revision<1)blockers.push("Save the venue draft first.");
 if(input.duplicates.length)blockers.push("An existing venue matches the name or address; resolve the duplicate before publishing.");
 if(input.inventoryRevision>0&&(input.inventoryParentRevision!==input.revision||input.inventoryIssues.length))blockers.push("Reconcile the saved inventory and its evidence before publication.");
 const eligibleAssetIds=input.inventory.assets.filter(a=>a.lifecycle==="current"&&a.presence==="present"&&a.quantity===1&&coveredFields(a,input.inventory.zones,input.draft.fields.map(f=>f.id)).length>0).map(a=>a.id);
 const exceptions:string[]=[];
 const excluded=input.inventory.assets.length-eligibleAssetIds.length;
 if(excluded)exceptions.push(excluded+" grouped, unverified, retired or unassigned asset records remain private and need reconciliation before enrollment.");
 if(input.inventoryRevision===0)exceptions.push("No inventory was saved. Basic venue publication requires no technology.");
 if(input.planStale)exceptions.push("Automation plan is stale; prior approvals will not be eligible for activation.");
 if(input.approvedCount)exceptions.push(input.approvedCount+" automation plan approvals remain separate from live activation.");
 return {blockers,exceptions,eligibleAssetIds,publicProfile:{name:input.draft.name,address:input.draft.address,timezone:input.draft.timezone,fields:input.draft.fields.map(({id,name,sport})=>({id,name,sport}))}};
}
