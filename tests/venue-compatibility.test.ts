import { test } from "node:test";
import assert from "node:assert/strict";
import { discoverCompatibility } from "../src/lib/venue-compatibility.ts";
import { type InventoryAsset, type InventoryDraft } from "../src/lib/venue-inventory.ts";
const a=(overrides:Partial<InventoryAsset>={}):InventoryAsset=>({id:"fixture",name:"Fixture",category:"scoreboard",manufacturer:"Daktronics",model:"Unknown model",quantity:1,presence:"present",operation:"working",ownership:"venue",lifecycle:"current",fieldIds:["1"],zoneIds:[],venueWide:false,source:null,replacesId:null,...overrides});
const find=(asset:InventoryAsset)=>discoverCompatibility({inventory:{assets:[asset],zones:[],absences:[]},fields:["1","2"],revision:1,parentRevision:1,currentParentRevision:1,issues:[]}).findings[0]!;
test("Daktronics read-only software path never certifies equipment or authorizes connection",()=>{
 const f=find(a()); assert.equal(f.softwarePath,"supported_read_only");assert.equal(f.status,"pending_verification");assert.match(f.prerequisites.join(" "),/authority/);assert.match(f.prerequisites.join(" "),/license/);
});
test("Fair-Play exact controller boundaries and no raw protocol claims",()=>{
 for(const model of ["MP-70","MP-73"])assert.equal(find(a({manufacturer:"Fair-Play",model})).softwarePath,"supported_read_only");
 for(const model of ["MP-80","MP-70x","", "MP-73 / MP-80"])assert.equal(find(a({manufacturer:"Fair-Play",model})).softwarePath,"pending_verification");
});
test("no false matches or generic adapter claim",()=>{
 for(const manufacturer of ["Nevco","Electro-Mech","Not Daktronics","generic","Other"])assert.equal(find(a({manufacturer})).status,"unavailable");
 assert.equal(find(a({manufacturer:""})).status,"pending_verification");
});
test("camera sports versus security, future network and weather are not live",()=>{
 const camera=find(a({category:"camera",manufacturer:"Hudl"}));assert.equal(camera.status,"pending_verification");assert.match(camera.prerequisites.join(" "),/security/);
 assert.equal(find(a({category:"network",manufacturer:"Cisco Meraki"})).status,"unavailable");
 assert.equal(find(a({category:"weather"})).status,"unavailable");
 assert.equal(find(a({category:"audio"})).status,"unavailable");
});
test("retired, unknown and absent are distinct; shared asset is not duplicated",()=>{
 const inventory:InventoryDraft={zones:[{id:"z",name:"Shared",fieldIds:["1","2"]}],assets:[a({zoneIds:["z"],quantity:2,ownership:"third_party"}),a({id:"retired",lifecycle:"retired"}),a({id:"unknown",presence:"unknown",operation:"unverified"})],absences:[{fieldId:"2",category:"lighting"}]};
 const r=discoverCompatibility({inventory,fields:["1","2"],revision:1,parentRevision:1,currentParentRevision:1,issues:[]});
 assert.equal(r.findings.length,4);assert.deepEqual(r.findings[0]!.fieldIds,["1","2"]);assert.match(r.findings[0]!.prerequisites.join(" "),/individual physical device/);
 assert.deepEqual(r.findings.map(f=>f.status),["pending_verification","not_applicable","pending_verification","not_applicable"]);
});
test("stale, unsaved or invalid snapshots fail closed",()=>{
 const input={inventory:{assets:[a()],absences:[],zones:[]},fields:["1"],revision:1,parentRevision:1,currentParentRevision:1,issues:[]};
 for(const override of [{revision:0},{currentParentRevision:2},{issues:["expired evidence"]}])assert.deepEqual(discoverCompatibility({...input,...override}),{blocked:true,findings:[]});
});
