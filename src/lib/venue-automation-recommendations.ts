import { getAutomationTemplate } from "./automation-engine.ts";
import { discoverCompatibility } from "./venue-compatibility.ts";
import { coveredFields, fieldCoverage, type InventoryDraft } from "./venue-inventory.ts";

export type FieldPolicy={fieldId:string;environment:"unknown"|"outdoor"|"indoor";trainer:"unknown"|"staffed"|"not_staffed";windowStart:string;windowEnd:string;bufferMinutes:number};
export type Recommendation={id:string;title:string;rank:number;fieldIds:string[];reason:string;effect:string;prerequisites:string[];templateKey:string|null;kind:"marketplace"|"assessment";activation:"blocked_until_published"};
export type RecommendationPlan={policies:FieldPolicy[];approvedKeys:string[]};
export const emptyPlan:RecommendationPlan={policies:[],approvedKeys:[]};
const isTime=(v:unknown):v is string=>typeof v==="string"&&/^([01]\d|2[0-3]):[0-5]\d$/.test(v);
const minute=(v:string)=>Number(v.slice(0,2))*60+Number(v.slice(3));
export function parsePolicies(input:unknown,fieldIds:readonly string[]):FieldPolicy[]{
 if(!Array.isArray(input)||input.length>100)throw new Error("Invalid field policies.");
 const seen=new Set<string>();
 return input.map((v:unknown)=>{
  if(!v||typeof v!=="object"||Array.isArray(v))throw new Error("Invalid field policy.");
  const p=v as Record<string,unknown>;
  if(typeof p.fieldId!=="string"||!fieldIds.includes(p.fieldId)||seen.has(p.fieldId))throw new Error("Invalid policy field.");
  seen.add(p.fieldId);
  if(p.environment!=="unknown"&&p.environment!=="outdoor"&&p.environment!=="indoor")throw new Error("Invalid environment.");
  if(p.trainer!=="unknown"&&p.trainer!=="staffed"&&p.trainer!=="not_staffed")throw new Error("Invalid trainer status.");
  const start=p.windowStart,end=p.windowEnd,buffer=p.bufferMinutes;
  if(typeof buffer!=="number"||!Number.isInteger(buffer)||buffer<0||buffer>180)throw new Error("Invalid scheduling buffer.");
  if(start!==""||end!==""){if(!isTime(start)||!isTime(end)||buffer<1||minute(end)-minute(start)<=buffer)throw new Error("Enter an approved same-day window and positive buffer shorter than the window.");}
  else if(buffer!==0)throw new Error("A buffer requires a playable window.");
  return {fieldId:p.fieldId,environment:p.environment,trainer:p.trainer,windowStart:start as string,windowEnd:end as string,bufferMinutes:buffer};
 });
}
export function parsePlan(value:unknown,fields:readonly string[]):RecommendationPlan{
 if(!value||typeof value!=="object"||Array.isArray(value))throw new Error("Invalid recommendation plan.");
 const p=value as Record<string,unknown>;
 if(!Array.isArray(p.approvedKeys)||p.approvedKeys.length>400||p.approvedKeys.some(k=>typeof k!=="string"||k.length>100)||new Set(p.approvedKeys).size!==p.approvedKeys.length)throw new Error("Invalid approvals.");
 return {policies:parsePolicies(p.policies,fields),approvedKeys:p.approvedKeys as string[]};
}
export type DiscoveryInput={inventory:InventoryDraft;fields:readonly string[];revision:number;parentRevision:number;currentParentRevision:number;issues:readonly string[]};
export function recommendAutomations(input:DiscoveryInput,policies:readonly FieldPolicy[]):{blocked:boolean;recommendations:Recommendation[]}{
 const compatible=discoverCompatibility(input);
 if(compatible.blocked)return {blocked:true,recommendations:[]};
 const all=[...new Set(input.fields)].sort();
 const out:Recommendation[]=[];
 const add=(id:string,title:string,rank:number,fieldIds:readonly string[],reason:string,effect:string,prerequisites:string[],requestedTemplate?:string)=>{
  const ids=[...new Set(fieldIds)].filter(id=>all.includes(id)).sort();
  if(!ids.length)return;
  const template=requestedTemplate?getAutomationTemplate(requestedTemplate):null;
  const templateKey=template&&template.templateStatus!=="disabled"?template.id:null;
  out.push({id,title,rank,fieldIds:ids,reason,effect,prerequisites:[...prerequisites,"Publish and verify canonical venue/field targets; obtain separately authorized installation and review."],templateKey,kind:templateKey?"marketplace":"assessment",activation:"blocked_until_published"});
 };
 const absent=(category:"lighting"|"audio"|"scoreboard")=>all.filter(id=>fieldCoverage(input.inventory,id,category,all)==="absent");
 const outdoors=all.filter(id=>policies.some(p=>p.fieldId===id&&p.environment==="outdoor"));
 const unlit=absent("lighting").filter(id=>!policies.some(p=>p.fieldId===id&&p.environment==="indoor"));
 const windowReady=unlit.filter(id=>policies.some(p=>p.fieldId===id&&p.environment==="outdoor"&&p.windowStart&&p.windowEnd&&p.bufferMinutes>0));
 if(unlit.length)add("daylight","Daylight-aware schedule review",10,unlit,"Field lighting explicitly recorded absent; "+windowReady.length+" of "+unlit.length+" fields have an operator-recorded outdoor setting and playable window.","Flag proposed scheduling outside approved playing windows; no schedule is edited.",["Confirm outdoor setting, approved local playable window and suitable turnaround/safety buffer for every affected field.","Check seasonal conditions and authoritative venue operating policy; sunset alone is not a playable cutoff. No automated scheduler is installed."]);
 add("weather-delay","Weather delay workflow",20,outdoors,"Operator recorded outdoor fields.","On an authoritative delay event, mark affected fields delayed and publish a venue alert.",["Verify venue weather profile, authoritative incident policy and notification audience. Never auto-clear a weather hold or replace emergency procedure."],"weather-delay");
 add("lightning-delay","Lightning delay workflow",21,outdoors,"Operator recorded outdoor fields.","On an authorized lightning delay, pause affected fields and publish an urgent alert.",["Verify incident authority, audience and field scope; no automatic clearance."],"lightning-delay");
 add("digital-notices","Digital field notices",30,absent("audio"),"PA explicitly recorded absent.","For authorized field closures, issue a digital venue alert and flag schedule impact; other messaging channels require separate configuration.",["Confirm audience, alert delivery and operator communication policy; no claim of push delivery."],"field-closed");
 add("schedule-changed","Schedule change dashboard",40,all,"Software-only workflow; installed hardware is not required.","Log authorized schedule changes and update operations dashboards.",["Confirm event source, targets and notification audience."],"schedule-changed");
 add("digital-score","Digital score assessment",50,absent("scoreboard"),"Scoreboard explicitly recorded absent.","Consider an authorized digital score display; no score source is created.",["Verify a licensed scoring source, field binding and source authority; no physical writes or fictional adapter."]);
 const current=input.inventory.assets.filter(a=>a.lifecycle==="current"&&a.presence==="present");
 for(const a of current){
  const fields=coveredFields(a,input.inventory.zones,all);
  const match=compatible.findings.find(f=>f.assetId===a.id);
  if(a.category==="scoreboard"&&match?.softwarePath==="supported_read_only")
   add("score-feed:"+a.id,"Read-only scoreboard feed assessment",45,fields,"A code-backed passive receiver exists; device eligibility is pending.","Evaluate authorized input routing; no control commands.",match.prerequisites);
  if(a.category==="camera"&&match?.status==="pending_verification")
   add("sports-video:"+a.id,"Sports video eligibility assessment",60,fields,"Camera presence is recorded; sports purpose and stream access are not established.","Assess an approved sports stream only; no camera access or livestream is enabled.",[...match.prerequisites,"Exclude security cameras and verify distribution permissions."]);
  if(a.category==="audio"&&a.zoneIds.length&&fields.length>1)
   add("shared-audio:"+a.id,"Shared audio zone assessment",65,fields,"One physical asset is assigned to shared coverage.","Review affected fields and zone routing together; no audio commands.",["Confirm physical zoning, approved control interface, owner authorization and announcement policy."]);
  if(a.category==="display")
   add("signage:"+a.id,"Permanent display sponsorship assessment",70,fields,"Permanent display recorded present.","Review eligible signage inventory and sponsorship opportunities.",["Verify display capability, owner authorization, content policy, scheduling and commercial approvals."]);
 }
 add("trainer","Onsite trainer dispatch assessment",25,all.filter(id=>policies.some(p=>p.fieldId===id&&p.trainer==="staffed")),"Operator recorded staffed trainer coverage.","Plan field-specific requests to the staffed trainer; not an emergency response substitute.",["Verify duty roster, availability, escalation and dispatch permissions. No dispatch is initiated."]);
 add("maintenance","Maintenance workflow assessment",75,[...new Set(current.flatMap(a=>coveredFields(a,input.inventory.zones,all)))],"Permanent equipment recorded present.","Plan field-linked maintenance requests and preventive checks.",["Confirm maintenance owner, equipment identity, service policy and request routing."]);
 return {blocked:false,recommendations:out.sort((a,b)=>a.rank-b.rank||a.id.localeCompare(b.id))};
}
export function planDecision(plan:RecommendationPlan,recommendations:readonly Recommendation[],key:string,approve:boolean):RecommendationPlan{
 if(!recommendations.some(r=>r.id===key))throw new Error("Recommendation is no longer available.");
 const keys=new Set(plan.approvedKeys);
 if(approve)keys.add(key);else keys.delete(key);
 return {...plan,approvedKeys:[...keys].sort()};
}
