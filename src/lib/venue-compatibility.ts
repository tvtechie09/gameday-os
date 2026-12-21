import { integrationProviders } from "./integration-framework.ts";
import { normalizeProviderKey, scoreboardAdapterCapabilities } from "./scoreboard-adapter-core.ts";
import { venueModeProviderDefinitions } from "./venue-mode-providers.ts";
import { coveredFields, type InventoryDraft, type InventoryAsset } from "./venue-inventory.ts";

export type CompatibilityStatus = "supported_read_only" | "pending_verification" | "unavailable" | "not_applicable";
export type CompatibilityFinding = {
  assetId: string;
  name: string;
  category: string;
  fieldIds: string[];
  status: CompatibilityStatus;
  softwarePath: CompatibilityStatus;
  provider: string | null;
  reason: string;
  prerequisites: string[];
};
type Candidate = Pick<CompatibilityFinding, "softwarePath" | "provider" | "reason" | "prerequisites">;
const unavailable = (reason:string):Candidate => ({softwarePath:"unavailable",provider:null,reason,prerequisites:[]});
const pending = (provider:string|null, reason:string, prerequisites:string[]):Candidate =>
  ({softwarePath:"pending_verification",provider,reason,prerequisites});
const exact = (value:string) => value.trim().toLowerCase().replace(/[^a-z0-9]/g,"");
const scoreboardChecks = [
  "Verify controller data plate, firmware, documented passive output and supported sport layout.",
  "Verify vendor approval, interface configuration, any required license and field capture fixture.",
  "Verify read-only network path, isolated power, owner authorization and per-device credentials.",
  "Review field binding, PRIMARY/SECONDARY/FALLBACK/DISPLAY_ONLY authority and echo prevention before activation.",
];
function candidate(a:InventoryAsset):Candidate {
  const maker=exact(a.manufacturer);
  if(a.category==="scoreboard"){
    const key=normalizeProviderKey(a.manufacturer);
    if(key==="daktronics"){
      const registered=integrationProviders.some(p=>p.key==="daktronics"&&p.category==="scoreboard");
      if(registered&&scoreboardAdapterCapabilities.daktronics.directions.includes("input"))
        return {provider:"Daktronics",softwarePath:"supported_read_only",reason:"Existing passive feed receiver; controller and site eligibility not established.",prerequisites:scoreboardChecks};
      return unavailable("Daktronics input path is not in the current registry.");
    }
    if(key==="fairplay"){
      const model=exact(a.model);
      if(!["mp70","mp73","mp80"].includes(model))
        return pending("Fair-Play","Controller model not established as MP-70, MP-73 or MP-80. No generic raw controller protocol support.",scoreboardChecks);
      if(!scoreboardAdapterCapabilities.fairplay.directions.includes("input"))return unavailable("Fair-Play input path is not available in the current adapter registry.");
      return {provider:"Fair-Play",softwarePath:model==="mp80"?"pending_verification":"supported_read_only",reason:model==="mp80"?"MP-80 local output must be confirmed; port support is not established.":"Passive labelled-output bridge exists; no generic raw protocol claim.",prerequisites:scoreboardChecks};
    }
    if(key==="nevco"||key==="electro_mech")
      return {...unavailable("Reserved provider key; no implemented input adapter."),provider:key==="nevco"?"Nevco":"Electro-Mech"};
    return maker?unavailable("No manufacturer-specific scoreboard input adapter is registered. Generic input is not a vendor compatibility claim."):pending(null,"Identify scoreboard manufacturer and controller model.",scoreboardChecks);
  }
  if(a.category==="camera"){
    const registered=integrationProviders.some(p=>p.key==="streaming");
    return registered?pending("Streaming framework","A camera does not establish a supported sports stream. No camera-level connector is inferred.",["Identify model, firmware, sports-video purpose versus security use, owner consent and distribution rights.","Verify documented streaming API/protocol, licenses, network access and approved sports feed. Never expose security video."]):unavailable("No streaming framework registered.");
  }
  if(a.category==="network"&&(maker==="meraki"||maker==="ciscomeraki")){
    const p=venueModeProviderDefinitions.find(p=>p.key==="meraki");
    return {...unavailable(p?"Meraki is listed in the venue-mode registry; no network API integration is implemented.":"No Meraki registry entry."),provider:"Cisco Meraki"};
  }
  if(a.category==="weather"){
    return {...unavailable("Venue weather service is software/location based; it does not establish local sensor integration."),provider:integrationProviders.some(p=>p.key==="weather")?"Weather (venue service)":null};
  }
  if(a.category==="unknown")return pending(null,"Confirm the equipment category before matching.",["Correct inventory category and identify model."]);
  return unavailable("No verified asset-specific integration path is registered for this equipment category.");
}
export function discoverCompatibility(input:{
 inventory:InventoryDraft; fields:readonly string[]; revision:number; parentRevision:number; currentParentRevision:number; issues:readonly string[];
}):{blocked:boolean;findings:CompatibilityFinding[]} {
  if(input.revision<1||input.parentRevision!==input.currentParentRevision||input.issues.length>0)return {blocked:true,findings:[]};
  const findings:CompatibilityFinding[]=input.inventory.assets.map(a=>{
    const core={assetId:a.id,name:a.name,category:a.category,fieldIds:coveredFields(a,input.inventory.zones,input.fields)};
    if(a.lifecycle==="retired")return {...core,status:"not_applicable",softwarePath:"not_applicable",provider:null,reason:"Retired equipment.",prerequisites:[]};
    if(a.presence!=="present")return {...core,status:"pending_verification",softwarePath:"not_applicable",provider:null,reason:"Presence has not been confirmed.",prerequisites:["Confirm equipment presence."]};
    const c=candidate(a);
    const prerequisites=[...c.prerequisites];
    if(!core.fieldIds.length)prerequisites.push("Confirm field or shared-zone coverage.");
    if(a.quantity!==1)prerequisites.push("Confirm individual physical device identity before activation.");
    if(a.operation!=="working")prerequisites.push("Confirm functioning equipment.");
    // Ownership is not the same as authorization. Inventory intentionally carries no
    // verified protocol/license/approval record. Never infer hardware compatibility.
    if(a.ownership!=="venue")prerequisites.push("Confirm ownership and authorized operator.");
    return {...core,...c,prerequisites,status:c.softwarePath==="unavailable"?"unavailable":"pending_verification"};
  });
  for(const a of input.inventory.absences) findings.push({assetId:"absence:"+a.fieldId+":"+a.category,name:"Confirmed absence",category:a.category,fieldIds:[a.fieldId],status:"not_applicable",softwarePath:"not_applicable",provider:null,reason:"No equipment present for this field and category.",prerequisites:[]});
  return {blocked:false,findings};
}
