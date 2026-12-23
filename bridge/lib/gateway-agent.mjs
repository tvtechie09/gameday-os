import { createHash,randomBytes } from "node:crypto";
import { constants,closeSync,fstatSync,lstatSync,mkdirSync,openSync,readFileSync,writeFileSync } from "node:fs";
import { dirname } from "node:path";
const tokenPattern=/^[A-Za-z0-9_-]{43}$/;
const idPattern=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const AGENT_VERSION="0.1.0";
export function gatewayOrigin(url){
 const parsed=new URL(url);
 if(parsed.username||parsed.password||parsed.pathname!=="/"||parsed.search||parsed.hash)throw new Error("Use the Townstand application origin only.");
 if(parsed.protocol!=="https:"&&!(parsed.protocol==="http:"&&["localhost","127.0.0.1","[::1]"].includes(parsed.hostname)))throw new Error("HTTPS required.");
 return parsed.origin;
}
export function validateIdentity(identity){
 if(!identity||typeof identity!=="object"||Object.keys(identity).length!==3||!idPattern.test(identity.gatewayId)||!tokenPattern.test(identity.token)||gatewayOrigin(identity.origin)!==identity.origin)throw new Error("Invalid gateway identity.");
 return identity;
}
export function createIdentity(origin,gatewayId){return validateIdentity({origin:gatewayOrigin(origin),gatewayId,token:randomBytes(32).toString("base64url")});}
export function tokenDigest(token){if(!tokenPattern.test(token))throw new Error("Invalid credential.");return createHash("sha256").update(token,"utf8").digest("hex");}
function privateDirectory(path){
 const directory=dirname(path);
 mkdirSync(directory,{recursive:true,mode:0o700});
 const info=lstatSync(directory);
 if(!info.isDirectory()||(info.mode&0o077)!==0)throw new Error("Identity directory must be private (0700).");
}
export function persistIdentity(path,identity){
 validateIdentity(identity);privateDirectory(path);
 const fd=openSync(path,constants.O_CREAT|constants.O_EXCL|constants.O_WRONLY|constants.O_NOFOLLOW,0o600);
 try{writeFileSync(fd,JSON.stringify(identity),"utf8");}finally{closeSync(fd);}
}
export function readIdentity(path){
 privateDirectory(path);
 const fd=openSync(path,constants.O_RDONLY|constants.O_NOFOLLOW);
 try{const stat=fstatSync(fd);if(!stat.isFile()||(stat.mode&0o077)!==0||stat.size>2048)throw new Error("Identity file must be private (0600).");return validateIdentity(JSON.parse(readFileSync(fd,"utf8")));}
 finally{closeSync(fd);}
}
export function heartbeatPayload(identity,transport,uptimeSeconds){
 validateIdentity(identity);
 if(!["unknown","ethernet","wifi","cellular"].includes(transport))throw new Error("Invalid transport.");
 return {gatewayId:identity.gatewayId,transport,version:AGENT_VERSION,uptimeSeconds:Math.max(0,Math.min(2147483647,Math.floor(uptimeSeconds)))};
}
export async function postGateway(identity,operation,payload,bearer,fetcher=fetch){
 validateIdentity(identity);
 if(!["claim","heartbeat","discovery"].includes(operation)||!tokenPattern.test(bearer))throw new Error("Invalid gateway request.");
 const response=await fetcher(identity.origin+"/api/integrations/gateways/"+operation,{method:"POST",redirect:"error",headers:{"content-type":"application/json",authorization:"Bearer "+bearer},body:JSON.stringify(payload),signal:AbortSignal.timeout(10000)});
 return response.status;
}
export function nextHeartbeatDelay(previous,success){return success?30000:Math.min(60000,Math.max(1000,previous*2));}
