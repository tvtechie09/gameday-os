import { createHash,randomBytes } from "node:crypto";
import { constants,closeSync,fstatSync,fsyncSync,linkSync,lstatSync,mkdirSync,openSync,readFileSync,unlinkSync,writeFileSync } from "node:fs";
import { basename,dirname,join } from "node:path";
const tokenPattern=/^[A-Za-z0-9_-]{43}$/;
const idPattern=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const AGENT_VERSION="0.1.1";
export function gatewayOrigin(url){
 const parsed=new URL(url);
 if(parsed.username||parsed.password||parsed.pathname!=="/"||parsed.search||parsed.hash)throw new Error("Use the Townstand application origin only.");
 if(parsed.protocol!=="https:"&&!(parsed.protocol==="http:"&&["localhost","127.0.0.1","[::1]"].includes(parsed.hostname)))throw new Error("HTTPS required.");
 return parsed.origin;
}
export function validateIdentity(identity){
 if(!identity||typeof identity!=="object"||Array.isArray(identity)||Object.keys(identity).length!==3||typeof identity.gatewayId!=="string"||typeof identity.token!=="string"||typeof identity.origin!=="string"||!idPattern.test(identity.gatewayId)||!tokenPattern.test(identity.token)||gatewayOrigin(identity.origin)!==identity.origin)throw new Error("Invalid gateway identity.");
 return identity;
}
export function createIdentity(origin,gatewayId){return validateIdentity({origin:gatewayOrigin(origin),gatewayId,token:randomBytes(32).toString("base64url")});}
export function tokenDigest(token){if(typeof token!=="string"||!tokenPattern.test(token))throw new Error("Invalid credential.");return createHash("sha256").update(token,"utf8").digest("hex");}
function isOwner(stat){return typeof process.getuid!=="function"||stat.uid===process.getuid();}
function privateDirectory(path){
 const directory=dirname(path);
 // The parent must be pre-provisioned on persistent storage; do not
 // create a whole unflushed ancestor chain.
 try{mkdirSync(directory,{mode:0o700});}catch(error){if(error?.code!=="EEXIST")throw error;}
 const info=lstatSync(directory);
 if(!info.isDirectory()||(info.mode&0o777)!==0o700||!isOwner(info))throw new Error("Identity directory must be owned by the agent (0700).");
 return directory;
}
function syncDirectory(directory,requirePrivate=true){
 const fd=openSync(directory,constants.O_RDONLY|constants.O_DIRECTORY|constants.O_NOFOLLOW);
 try{
  const info=fstatSync(fd);
  if(!info.isDirectory()||(requirePrivate&&((info.mode&0o777)!==0o700||!isOwner(info))))throw new Error("Identity directory changed.");
  fsyncSync(fd);
 }finally{closeSync(fd);}
}
// No-overwrite publication: the complete private temporary file is flushed first,
// then linked into the final name, and the directory is flushed before claiming.
// A crash before publication cannot expose a partial final identity.
export function persistIdentity(path,identity){
 validateIdentity(identity);const directory=privateDirectory(path);
 const temp=join(directory,"."+basename(path)+".pending-"+randomBytes(16).toString("hex"));
 let fd,created=false;
 try{
  fd=openSync(temp,constants.O_CREAT|constants.O_EXCL|constants.O_WRONLY|constants.O_NOFOLLOW,0o600);created=true;
  const info=fstatSync(fd);
  if(!info.isFile()||(info.mode&0o777)!==0o600||!isOwner(info))throw new Error("Identity file must be private (0600).");
  writeFileSync(fd,JSON.stringify(identity),"utf8");fsyncSync(fd);
  closeSync(fd);fd=undefined;
  // Unlike rename(), link() atomically fails if path already exists.
  linkSync(temp,path);
  syncDirectory(directory);syncDirectory(dirname(directory),false);
 }finally{
  if(fd!==undefined)closeSync(fd);
  if(created){unlinkSync(temp);syncDirectory(directory);}
 }
}
export function readIdentity(path,{durable=false}={}){
 const directory=privateDirectory(path);
 const fd=openSync(path,(durable?constants.O_RDWR:constants.O_RDONLY)|constants.O_NOFOLLOW|constants.O_NONBLOCK);
 try{
  const stat=fstatSync(fd);
  if(!stat.isFile()||(stat.mode&0o777)!==0o600||!isOwner(stat)||stat.size>2048)throw new Error("Identity file must be owned by the agent (0600).");
  const identity=validateIdentity(JSON.parse(readFileSync(fd,"utf8")));
  // Enrollment retry after a lost process may find a published name whose
  // directory was not flushed. Reconfirm durability before any claim.
  if(durable){fsyncSync(fd);syncDirectory(directory);syncDirectory(dirname(directory),false);}
  return identity;
 }finally{closeSync(fd);}
}
export function heartbeatPayload(identity,transport,uptimeSeconds){
 validateIdentity(identity);
 if(!["unknown","ethernet","wifi","cellular"].includes(transport))throw new Error("Invalid transport.");
 return {gatewayId:identity.gatewayId,transport,version:AGENT_VERSION,uptimeSeconds:Math.max(0,Math.min(2147483647,Math.floor(uptimeSeconds)))};
}
export async function postGateway(identity,operation,payload,bearer,fetcher=fetch){
 validateIdentity(identity);
 if(!["claim","heartbeat","discovery"].includes(operation)||typeof bearer!=="string"||!tokenPattern.test(bearer))throw new Error("Invalid gateway request.");
 const response=await fetcher(identity.origin+"/api/integrations/gateways/"+operation,{method:"POST",redirect:"error",headers:{"content-type":"application/json",authorization:"Bearer "+bearer},body:JSON.stringify(payload),signal:AbortSignal.timeout(10000)});
 const status=response.status;
 // Consume no response content and cancel unused body; retain auth status.
 try{await response.body?.cancel();}catch{/* safe status already received */}
 return status;
}
export function nextHeartbeatDelay(previous,success){return success?30000:Math.min(60000,Math.max(1000,previous*2));}

// The device keeps only current health, never queues historical heartbeat writes.
// Inject clock/sleep in tests; production callers use the real network and timer.
export async function runHeartbeatLoop(send,wait,onRetry=()=>{},signal){
 let delay=1000;
 while(!signal?.aborted){
  let status;
  try{status=await send();}catch{/* Transient transport failures. */}
  if(status===401||status===403)return "revoked";
  if(signal?.aborted)return "stopped";
  const success=status===200;
  delay=nextHeartbeatDelay(delay,success);
  if(!success)onRetry();
  try{await wait(delay,signal);}catch(error){if(signal?.aborted)return "stopped";throw error;}
 }
 return "stopped";
}
