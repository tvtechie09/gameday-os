#!/usr/bin/env node
// Health gateway plus explicit one-shot TCP connectivity check. No scans, device commands, vendor connections
// or scoreboard ingestion. The OS owns Ethernet/Wi-Fi/cellular routing.
import { resolve } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { createIdentity,gatewayOrigin,heartbeatPayload,runHeartbeatLoop,persistIdentity,postGateway,readIdentity,tokenDigest } from "./lib/gateway-agent.mjs";
import { runApprovedDiscovery } from "./lib/gateway-discovery.mjs";
const path=resolve(process.env.TOWNSTAND_GATEWAY_IDENTITY||"./gateway-private/identity.json");
const transport=process.env.TOWNSTAND_GATEWAY_TRANSPORT||"unknown";
async function heartbeat(identity){
 return postGateway(identity,"heartbeat",heartbeatPayload(identity,transport,process.uptime()),identity.token);
}
async function claimCode(){
 let value="";
 for await(const chunk of process.stdin){value+=chunk.toString("utf8");if(value.length>128)throw new Error("Invalid code.");}
 value=value.trim();
 if(!/^[A-Za-z0-9_-]{43}$/.test(value))throw new Error("Invalid code.");
 return value;
}
async function enroll(){
 const origin=gatewayOrigin(process.env.TOWNSTAND_GATEWAY_URL||"");
 const gatewayId=process.env.TOWNSTAND_GATEWAY_ID||"";
 let identity;
 try{identity=readIdentity(path,{durable:true});}catch(error){if(error?.code!=="ENOENT")throw error;identity=createIdentity(origin,gatewayId);persistIdentity(path,identity);}
 if(identity.origin!==origin||identity.gatewayId!==gatewayId)throw new Error("Existing identity is bound to a different gateway.");
 // If the prior claim response was lost, the securely stored token can already
 // authenticate. Avoid consuming another claim or overwriting the identity.
 try{if(await heartbeat(identity)===200){console.log("Gateway already paired.");return;}}catch{/* Retry claim safely. */}
 const code=await claimCode();
 const status=await postGateway(identity,"claim",{gatewayId:identity.gatewayId,deviceTokenHash:tokenDigest(identity.token)},code);
 if(status!==200){if(await heartbeat(identity)===200){console.log("Gateway paired.");return;}throw new Error("Claim rejected.");}
 console.log("Gateway paired. Start the heartbeat agent.");
}
function configuredIdentity(){
 const identity=readIdentity(path);
 if(process.env.TOWNSTAND_GATEWAY_URL&&gatewayOrigin(process.env.TOWNSTAND_GATEWAY_URL)!==identity.origin)throw new Error("Configured origin mismatch.");
 if(process.env.TOWNSTAND_GATEWAY_ID&&process.env.TOWNSTAND_GATEWAY_ID!==identity.gatewayId)throw new Error("Configured gateway mismatch.");
 return identity;
}
async function run(){
 const identity=configuredIdentity();
 heartbeatPayload(identity,transport,0);
 const controller=new AbortController();
 const stop=()=>controller.abort();
 process.once("SIGTERM",stop);process.once("SIGINT",stop);
 try{
  const outcome=await runHeartbeatLoop(()=>heartbeat(identity),(delay,signal)=>sleep(delay,undefined,{signal}),()=>console.warn("Gateway heartbeat unavailable; retrying."),controller.signal);
  if(outcome==="revoked"){console.error("Gateway not authorized. Stop and contact the venue administrator.");process.exitCode=1;}
 }finally{process.removeListener("SIGTERM",stop);process.removeListener("SIGINT",stop);}
}

try{
 if(process.argv[2]==="enroll")await enroll();
 else if(process.argv[2]==="run")await run();
 else if(process.argv[2]==="discover"){
  let value="";
  for await(const chunk of process.stdin){value+=chunk.toString("utf8");if(value.length>512)throw new Error("Invalid input.");}
  if(!await runApprovedDiscovery(configuredIdentity(),JSON.parse(value),postGateway))throw new Error("Discovery rejected.");
  console.log("Connectivity result submitted. Review in Townstand.");
 }
 else{console.error("Use enroll, run or discover.");process.exitCode=1;}
}catch{console.error("Gateway operation failed safely. Check configuration, private identity file, and enrollment status.");process.exitCode=1;}
