import { gatewayIdPattern } from "./gateway-enrollment.ts";
export function parseDiscoveryStep(input:unknown){
 if(!input||typeof input!=="object"||Array.isArray(input))throw new Error("Invalid discovery payload.");
 const p=input as Record<string,unknown>;
 if(Object.keys(p).length!==3||typeof p.gatewayId!=="string"||!gatewayIdPattern.test(p.gatewayId)||typeof p.jobId!=="string"||!gatewayIdPattern.test(p.jobId)||typeof p.step!=="string"||!["start","reachable","unreachable"].includes(p.step))throw new Error("Invalid discovery payload.");
 return {gatewayId:p.gatewayId,jobId:p.jobId,step:p.step};
}
export function discoveryRecommendation(category:string,result:string|null){
 if(result!=="reachable")return result==="unreachable"?"Check local power, cable, routing and the approved interface; do not infer equipment absence.":"Confirm the equipment interface with its owner before checking connectivity.";
 const next:Record<string,string>={scoreboard:"Verify the manufacturer-supported read-only scoreboard interface and source authority.",camera:"Verify sports-video provider permission and supported read-only metadata access; exclude security video.",audio:"Verify audio controller model, approved zones and supported status-only interface.",lighting:"Verify controller model and documented status-only interface.",networking:"Verify owner-approved network health interface."};
 return (Object.hasOwn(next,category)?next[category]:undefined)??"Verify the manufacturer, model and documented read-only interface.";
}
