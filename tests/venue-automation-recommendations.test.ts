import { test } from "node:test";
import assert from "node:assert/strict";
import { recommendAutomations, parsePolicies, planDecision, emptyPlan, type FieldPolicy } from "../src/lib/venue-automation-recommendations.ts";
import type {InventoryAsset,InventoryDraft} from "../src/lib/venue-inventory.ts";
const fields=["b1","b2","b3","b4","s1","s2","s3","s4"];
const asset=(id:string,category:InventoryAsset["category"],overrides:Partial<InventoryAsset>={}):InventoryAsset=>({id,name:id,category,manufacturer:"",model:"",quantity:1,presence:"present",operation:"working",ownership:"venue",lifecycle:"current",fieldIds:[],zoneIds:[],venueWide:false,source:null,replacesId:null,...overrides});
const policy=(fieldId:string,overrides:Partial<FieldPolicy>={}):FieldPolicy=>({fieldId,environment:"unknown",trainer:"unknown",windowStart:"",windowEnd:"",bufferMinutes:0,...overrides});
const mixed:InventoryDraft={zones:[{id:"shared",name:"Shared",fieldIds:["s2","s3"]}],assets:[asset("c1","camera",{fieldIds:["b1"],quantity:6}),asset("c2","camera",{fieldIds:["b2"],quantity:6}),asset("speaker","audio",{zoneIds:["shared"]})],absences:fields.slice(0,4).flatMap(fieldId=>(["audio","lighting","scoreboard"] as const).map(category=>({fieldId,category})))};
const input={inventory:mixed,fields,revision:1,parentRevision:2,currentParentRevision:2,issues:[]};
const get=(p:FieldPolicy[]=[])=>recommendAutomations(input,p).recommendations;
test("mixed eight-field site: explicit absences only, shared audio and cameras scoped",()=>{
 const r=get();
 for(const id of ["daylight","digital-notices","digital-score"])assert.deepEqual(r.find(x=>x.id===id)?.fieldIds,fields.slice(0,4));
 assert.deepEqual(r.find(x=>x.id==="shared-audio:speaker")?.fieldIds,["s2","s3"]);
 assert.deepEqual(r.filter(x=>x.id.startsWith("sports-video:")).map(x=>x.fieldIds),[["b1"],["b2"]]);
 assert.ok(r.every(x=>x.activation==="blocked_until_published"));
 assert.equal(r.find(x=>x.id==="digital-notices")?.templateKey,"field-closed");
 assert.ok(r.find(x=>x.id==="sports-video:c1")?.prerequisites.some(x=>x.includes("security")));
});
test("unknown lighting/PA is not absence; no-tech venue receives software-only recommendation",()=>{
 const r=recommendAutomations({...input,inventory:{assets:[],absences:[],zones:[]}},[]).recommendations;
 assert.deepEqual(r.map(x=>x.id),["schedule-changed"]);
 assert.equal(r[0]?.templateKey,"schedule-changed");
});
test("environment and staffing require explicit operator policy; no unsafe auto-clear",()=>{
 const r=get([policy("b1",{environment:"outdoor",trainer:"staffed",windowStart:"08:00",windowEnd:"17:00",bufferMinutes:45}),policy("b2",{environment:"indoor",trainer:"not_staffed"})]);
 assert.deepEqual(r.find(x=>x.id==="weather-delay")?.fieldIds,["b1"]);
 assert.deepEqual(r.find(x=>x.id==="trainer")?.fieldIds,["b1"]);
 assert.deepEqual(r.find(x=>x.id==="daylight")?.fieldIds,["b1","b3","b4"]);
 assert.match(r.find(x=>x.id==="weather-delay")!.prerequisites.join(" "),/Never auto-clear/);
 assert.ok(!r.some(x=>x.templateKey==="game-final"));
});
test("only code-backed read-only scoreboard paths suggested and no hardware write",()=>{
 const inventory={assets:[asset("d","scoreboard",{manufacturer:"Daktronics",fieldIds:["b1"]}),asset("n","scoreboard",{manufacturer:"Nevco",fieldIds:["b2"]}),asset("retired","display",{lifecycle:"retired",fieldIds:["b1"]})],zones:[],absences:[]};
 const r=recommendAutomations({...input,inventory},[]).recommendations;
 assert.deepEqual(r.filter(x=>x.id.startsWith("score-feed:")).map(x=>x.id),["score-feed:d"]);
 assert.ok(!r.some(x=>x.id.startsWith("signage:")));
});
test("stale, unsaved and invalid inventory blocks all recommendations",()=>{
 for(const patch of [{revision:0},{currentParentRevision:3},{issues:["conflicting absence"]}])assert.deepEqual(recommendAutomations({...input,...patch},[]),{blocked:true,recommendations:[]});
});
test("wall-clock policy validation rejects cross-field, malformed, tiny or overnight window",()=>{
 assert.equal(parsePolicies([policy("b1",{windowStart:"08:00",windowEnd:"17:00",bufferMinutes:30})],fields).length,1);
 for(const p of [policy("outside"),policy("b1",{windowStart:"18:00",windowEnd:"07:00",bufferMinutes:30}),policy("b1",{windowStart:"08:00",windowEnd:"08:15",bufferMinutes:30}),policy("b1",{windowStart:"08:00",windowEnd:"17:00",bufferMinutes:0}),policy("b1",{windowStart:"25:00",windowEnd:"17:00",bufferMinutes:10})])assert.throws(()=>parsePolicies([p],fields));
 assert.throws(()=>parsePolicies([policy("b1"),policy("b1")],fields));
});
test("approval and withdrawal idempotent, unknown recommendations rejected; no activation status",()=>{
 const r=get();const a=planDecision(emptyPlan,r,"digital-notices",true);
 assert.deepEqual(planDecision(a,r,"digital-notices",true),a);
 assert.deepEqual(planDecision(planDecision(a,r,"digital-notices",false),r,"digital-notices",false),emptyPlan);
 assert.throws(()=>planDecision(a,r,"foreign",true));
});
test("deterministic ranking and field coverage",()=>{
 const r=get();assert.deepEqual(r.map(x=>x.rank),r.map(x=>x.rank).sort((a,b)=>a-b));
 assert.deepEqual(recommendAutomations({...input,fields:[...fields].reverse()},[]).recommendations,r);
});
