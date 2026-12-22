import { test } from "node:test";
import assert from "node:assert/strict";
import { reviewPublication } from "../src/lib/venue-publication.ts";
import type {InventoryAsset} from "../src/lib/venue-inventory.ts";
const draft={name:"Fictional Park",address:"Example Address",timezone:"America/Chicago",description:"private",mapUrl:"https://example.com/private",mapNotes:"private",fields:[{id:"a",name:"Field A",sport:"baseball",mapLabel:"private"}]};
const input={draft,revision:1,duplicates:[],inventory:{assets:[],zones:[],absences:[]},inventoryRevision:0,inventoryParentRevision:1,inventoryIssues:[],planStale:false,approvedCount:0};
test("software only venue may publish without inventory; public projection excludes private metadata",()=>{
 const r=reviewPublication(input);assert.deepEqual(r.blockers,[]);assert.deepEqual(r.publicProfile,{name:draft.name,address:draft.address,timezone:draft.timezone,fields:[{id:"a",name:"Field A",sport:"baseball"}]});assert.equal(r.eligibleAssetIds.length,0);
});
test("duplicate, unsaved and stale inventory fail closed",()=>{
 assert.ok(reviewPublication({...input,duplicates:[{}]}).blockers.length);
 assert.ok(reviewPublication({...input,revision:0}).blockers.length);
 assert.ok(reviewPublication({...input,inventoryRevision:1,inventoryParentRevision:0}).blockers.length);
 assert.ok(reviewPublication({...input,inventoryRevision:1,inventoryIssues:["expired photo"]}).blockers.length);
});
test("individually identified current assets only; approvals remain separate",()=>{
 const a:InventoryAsset={id:"asset",name:"speaker",category:"audio",manufacturer:"",model:"",quantity:1,presence:"present",operation:"unverified",ownership:"unknown",lifecycle:"current",fieldIds:["a"],zoneIds:[],venueWide:false,source:null,replacesId:null};
 const r=reviewPublication({...input,inventoryRevision:1,approvedCount:1,inventory:{assets:[a,{...a,id:"group",quantity:6},{...a,id:"unknown",presence:"unknown"},{...a,id:"retired",lifecycle:"retired"},{...a,id:"unassigned",fieldIds:[]}],zones:[],absences:[]}});
 assert.deepEqual(r.eligibleAssetIds,["asset"]);assert.ok(r.exceptions.some(x=>x.includes("4 grouped")));assert.ok(r.exceptions.some(x=>x.includes("separate")));
});
