import { createHash,randomBytes } from "node:crypto";
export const gatewayTransports=["unknown","ethernet","wifi","cellular"] as const;
export type GatewayTransport=typeof gatewayTransports[number];
export const gatewayTokenPattern=/^[A-Za-z0-9_-]{43}$/;
export const gatewayHashPattern=/^[0-9a-f]{64}$/;
export const gatewayIdPattern=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const gatewayVersionPattern=/^[0-9]+[.][0-9]+[.][0-9]+$/;
export const gatewayBodyLimit=2048;
export const gatewayOfflineAfterMs=120_000;
export const gatewayClaimLifetimeMinutes=15;
export function makeGatewayClaim(){const code=randomBytes(32).toString("base64url");return {code,hash:hashGatewayToken(code)};}
export function hashGatewayToken(value:string){return createHash("sha256").update(value,"utf8").digest("hex");}
export function readBearer(value:string|null){const match=/^Bearer ([A-Za-z0-9_-]{43})$/i.exec(value??"");return match?.[1]??null;}
function object(input:unknown):Record<string,unknown>{
 if(!input||typeof input!=="object"||Array.isArray(input))throw new Error("Invalid gateway payload.");
 return input as Record<string,unknown>;
}
function exactKeys(value:Record<string,unknown>,keys:string[]){if(Object.keys(value).length!==keys.length||keys.some(k=>!Object.hasOwn(value,k)))throw new Error("Unexpected gateway payload.");}
function id(value:unknown):string{if(typeof value!=="string"||!gatewayIdPattern.test(value))throw new Error("Invalid gateway identity.");return value;}
export function parseGatewayClaim(input:unknown){
 const p=object(input);exactKeys(p,["gatewayId","deviceTokenHash"]);
 if(typeof p.deviceTokenHash!=="string"||!gatewayHashPattern.test(p.deviceTokenHash))throw new Error("Invalid gateway credential.");
 return {gatewayId:id(p.gatewayId),deviceTokenHash:p.deviceTokenHash};
}
export function parseGatewayHeartbeat(input:unknown){
 const p=object(input);exactKeys(p,["gatewayId","transport","version","uptimeSeconds"]);
 if(typeof p.transport!=="string"||!gatewayTransports.some(t=>t===p.transport))throw new Error("Invalid transport.");
 if(typeof p.version!=="string"||p.version.length>24||!gatewayVersionPattern.test(p.version))throw new Error("Invalid version.");
 if(typeof p.uptimeSeconds!=="number"||!Number.isInteger(p.uptimeSeconds)||p.uptimeSeconds<0||p.uptimeSeconds>2147483647)throw new Error("Invalid uptime.");
 return {gatewayId:id(p.gatewayId),transport:p.transport as GatewayTransport,version:p.version,uptimeSeconds:p.uptimeSeconds};
}
// No trust in Content-Length alone; count streamed bytes before decoding.
export async function readGatewayJson(request:Request){
 const type=request.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase();
 if(type!=="application/json")throw new Error("JSON required.");
 const length=request.headers.get("content-length");
 if(length!==null&&(!/^\d+$/.test(length)||Number(length)>gatewayBodyLimit))throw new Error("Payload too large.");
 const body=request.body?.getReader();if(!body)throw new Error("Payload required.");
 const chunks:Uint8Array[]=[];let count=0;
 try{while(true){const next=await body.read();if(next.done)break;count+=next.value.byteLength;if(count>gatewayBodyLimit){await body.cancel();throw new Error("Payload too large.");}chunks.push(next.value);}}
 finally{body.releaseLock();}
 return JSON.parse(Buffer.concat(chunks).toString("utf8")) as unknown;
}
export function gatewayHealth(status:string,lastSeen:string|null,claimExpiresAt:string|null,now=Date.now()){
 if(status==="revoked")return "revoked";
 if(status==="pending")return claimExpiresAt&&Date.parse(claimExpiresAt)>now?"awaiting_pairing":"pairing_expired";
 if(status!=="active")return "unknown";
 const seen=lastSeen?Date.parse(lastSeen):NaN;
 if(!Number.isFinite(seen))return "awaiting_heartbeat";
 return seen<=now&&now-seen<=gatewayOfflineAfterMs?"reporting":"offline";
}
