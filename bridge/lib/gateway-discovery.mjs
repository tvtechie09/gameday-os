import { connect, isIPv4 } from "node:net";
const idPattern=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
// Exact RFC1918 IPv4 only: no ranges, DNS, public/link-local/loopback addresses.
export function parseLocalTarget(value){
 if(!value||typeof value!=="object"||Object.keys(value).length!==4||value.authorized!==true||typeof value.jobId!=="string"||!idPattern.test(value.jobId)||typeof value.host!=="string"||!isIPv4(value.host)||!Number.isInteger(value.port)||value.port<1||value.port>65535)throw new Error("Invalid local target.");
 const [a,b,,d]=value.host.split(".").map(Number);
 if(!(a===10||a===172&&b>=16&&b<=31||a===192&&b===168)||d===0||d===255)throw new Error("Exact private host required.");
 return {jobId:value.jobId,host:value.host,port:value.port};
}
export async function verifySingleEndpoint(target,probe=connect){
 return new Promise(resolve=>{
  const socket=probe({host:target.host,port:target.port,family:4});
  let done=false;
  const finish=result=>{if(done)return;done=true;clearTimeout(timer);socket.destroy();resolve(result);};
  const timer=setTimeout(()=>finish("unreachable"),3000);
  socket.once("connect",()=>finish("reachable"));
  socket.once("error",()=>finish("unreachable"));
 });
}
export async function runApprovedDiscovery(identity,target,post,probe=verifySingleEndpoint){
 const p=parseLocalTarget(target);
 if(await post(identity,"discovery",{gatewayId:identity.gatewayId,jobId:p.jobId,step:"start"},identity.token)!==200)return false;
 const result=await probe(p);
 if(!["reachable","unreachable"].includes(result))throw new Error("Invalid result.");
 return await post(identity,"discovery",{gatewayId:identity.gatewayId,jobId:p.jobId,step:result},identity.token)===200;
}
