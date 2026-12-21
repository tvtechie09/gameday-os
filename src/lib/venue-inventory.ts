import { EQUIPMENT_CATEGORIES, type EquipmentCategory, type ReviewedFinding } from "./equipment-evidence.ts";
export type CoverageZone = { id:string; name:string; fieldIds:string[] };
export type EvidenceRef = { id:string; revision:number; index:number };
export type InventoryAsset = { id:string; name:string; category:EquipmentCategory; manufacturer:string; model:string; quantity:number|null; presence:"unknown"|"present"; operation:"unverified"|"working"|"offline"|"degraded"; ownership:"unknown"|"venue"|"third_party"; lifecycle:"current"|"retired"; fieldIds:string[]; zoneIds:string[]; venueWide:boolean; source:EvidenceRef|null; replacesId:string|null };
export type Absence = { fieldId:string; category:EquipmentCategory };
export type InventoryDraft = { zones:CoverageZone[]; assets:InventoryAsset[]; absences:Absence[] };
export type ConfirmedObservation = { ref:EvidenceRef; fieldId:string|null; finding:ReviewedFinding };
export const emptyInventory: InventoryDraft = {zones:[],assets:[],absences:[]};
export const uuid = (v:unknown):v is string => typeof v==="string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const obj=(v:unknown):v is Record<string,unknown> => Boolean(v && typeof v==="object" && !Array.isArray(v));
function str(v:unknown, n:number){if(typeof v!=="string"||v.length>n)throw new Error("Invalid inventory text.");return v.trim();}
function list(v:unknown,n:number):unknown[]{if(!Array.isArray(v)||v.length>n)throw new Error("Inventory limit exceeded.");return v;}
function id(v:unknown){if(!uuid(v))throw new Error("Invalid identifier.");return v;}
function oneOf<T extends string>(v:unknown, choices:readonly T[]):T {if(typeof v!=="string"||!choices.some(c=>c===v))throw new Error("Invalid inventory status.");return v as T;}
function ids(v:unknown,max=100){const a=list(v,max).map(id);if(new Set(a).size!==a.length)throw new Error("Duplicate assignment.");return a;}
export function evidenceKey(r:EvidenceRef){return r.id+":"+r.revision+":"+r.index;}
function ref(v:unknown):EvidenceRef|null {
 if(v===null)return null;if(!obj(v)||typeof v.revision!=="number"||!Number.isSafeInteger(v.revision)||v.revision<1||typeof v.index!=="number"||!Number.isInteger(v.index)||v.index<0||v.index>11)throw new Error("Invalid evidence reference.");
 return {id:id(v.id),revision:v.revision,index:v.index};
}
export function parseInventory(value:unknown):InventoryDraft {
 if(!obj(value))throw new Error("Invalid inventory.");
 const zones=list(value.zones,50).map(z=>{if(!obj(z))throw new Error("Invalid zone.");return {id:id(z.id),name:str(z.name,100),fieldIds:ids(z.fieldIds)};});
 const assets=list(value.assets,200).map(a=>{
  if(!obj(a))throw new Error("Invalid equipment.");
  if(a.quantity!==null&&(typeof a.quantity!=="number"||!Number.isInteger(a.quantity)||a.quantity<1||a.quantity>100))throw new Error("Invalid equipment count.");
  if(typeof a.venueWide!=="boolean")throw new Error("Invalid coverage.");
  return {id:id(a.id),name:str(a.name,120),category:oneOf(a.category,EQUIPMENT_CATEGORIES),manufacturer:str(a.manufacturer,120),model:str(a.model,120),quantity:a.quantity as number|null,
   presence:oneOf(a.presence,["unknown","present"] as const),operation:oneOf(a.operation,["unverified","working","offline","degraded"] as const),ownership:oneOf(a.ownership,["unknown","venue","third_party"] as const),lifecycle:oneOf(a.lifecycle,["current","retired"] as const),
   fieldIds:ids(a.fieldIds),zoneIds:ids(a.zoneIds,50),venueWide:a.venueWide,source:ref(a.source),replacesId:a.replacesId===null?null:id(a.replacesId)};
 });
 const absences=list(value.absences,1100).map(a=>{if(!obj(a))throw new Error("Invalid assessment.");return {fieldId:id(a.fieldId),category:oneOf(a.category,EQUIPMENT_CATEGORIES)};});
 if(new Set(zones.map(z=>z.id)).size!==zones.length||new Set(assets.map(a=>a.id)).size!==assets.length)throw new Error("Duplicate inventory identifier.");
 return {zones,assets,absences};
}
export function coveredFields(asset:InventoryAsset, zones:CoverageZone[], fields:readonly string[]):string[] {
 const known=new Set(fields);
 if(asset.venueWide)return [...known];
 return [...new Set([...asset.fieldIds,...zones.filter(z=>asset.zoneIds.includes(z.id)).flatMap(z=>z.fieldIds)])].filter(x=>known.has(x));
}
export function fieldCoverage(inventory:InventoryDraft,fieldId:string,category:EquipmentCategory,fields:readonly string[]):"present"|"absent"|"unknown"|"conflict"{
 const present=inventory.assets.some(a=>a.lifecycle==="current"&&a.presence==="present"&&a.category===category&&coveredFields(a,inventory.zones,fields).includes(fieldId));
 const absent=inventory.absences.some(a=>a.fieldId===fieldId&&a.category===category);
 return present&&absent?"conflict":present?"present":absent?"absent":"unknown";
}
export function inventoryIssues(inventory:InventoryDraft, fields:readonly string[], observations:ConfirmedObservation[]):string[]{
 const result:string[]=[];const known=new Set(fields),zoneIds=new Set(inventory.zones.map(z=>z.id));
 const observed=new Set(observations.filter(o=>o.finding.decision==="confirmed").map(o=>evidenceKey(o.ref)));
 const uses=new Set<string>(),zoneNames=new Set<string>(),assessments=new Set<string>(),replacements=new Set<string>();
 for(const z of inventory.zones){const n=z.name.toLowerCase().replace(/\s+/g," ");if(!n||zoneNames.has(n))result.push("Zone names must be nonempty and unique.");zoneNames.add(n);if(!z.fieldIds.length||z.fieldIds.some(id=>!known.has(id)))result.push("Zone coverage must reference saved fields.");}
 for(const a of inventory.assets){
  if(!a.name)result.push("Name each equipment record.");
  if(a.fieldIds.some(id=>!known.has(id))||a.zoneIds.some(id=>!zoneIds.has(id)))result.push("Equipment references a removed field or zone.");
  if(a.venueWide&&(a.fieldIds.length||a.zoneIds.length))result.push("Choose venue-wide OR selected field/zone coverage.");
  if(a.presence==="unknown"&&a.operation!=="unverified")result.push("Unknown equipment presence requires unverified operation.");
  if(a.source){const k=evidenceKey(a.source);if(!observed.has(k))result.push("Evidence changed, expired or was removed; re-review or unlink the observation.");if(uses.has(k))result.push("A confirmed observation is already represented by another record.");uses.add(k);}
  if(a.replacesId){const old=inventory.assets.find(x=>x.id===a.replacesId);if(!old||old.id===a.id||old.lifecycle!=="retired"||old.category!==a.category||replacements.has(a.replacesId))result.push("Replacement must reference one distinct retired record of the same category.");replacements.add(a.replacesId);}
 }
 for(const a of inventory.assets){const seen=new Set([a.id]);let p=a.replacesId;while(p){if(seen.has(p)){result.push("Equipment replacement history cannot contain cycles.");break;}seen.add(p);p=inventory.assets.find(x=>x.id===p)?.replacesId??null;}}
 for(const a of inventory.absences){const k=a.fieldId+":"+a.category;if(!known.has(a.fieldId)||a.category==="unknown"||assessments.has(k))result.push("Invalid or duplicate absence assessment.");assessments.add(k);if(fieldCoverage(inventory,a.fieldId,a.category,fields)==="conflict")result.push("An absence assessment conflicts with assigned equipment.");}
 return [...new Set(result)];
}
// Final activation must not invent physical identities or authorization.
export function activationBlockers(inventory:InventoryDraft):string[]{
 return inventory.assets.filter(a=>a.lifecycle==="current"&&(a.quantity!==1||a.presence!=="present")).map(a=>a.name+": verify presence and separate grouped observations into individual physical assets.");
}
export function fromObservation(o:ConfirmedObservation,assetId:string):InventoryAsset {
 if(o.finding.decision!=="confirmed")throw new Error("Only confirmed observations can be imported.");
 return {id:assetId,name:(o.finding.category+" "+(o.finding.model??o.finding.manufacturer??"observation")).slice(0,120),category:o.finding.category,manufacturer:o.finding.manufacturer??"",model:o.finding.model??"",quantity:o.finding.count,presence:"present",operation:"unverified",ownership:"unknown",lifecycle:"current",fieldIds:o.fieldId?[o.fieldId]:[],zoneIds:[],venueWide:false,source:o.ref,replacesId:null};
}
