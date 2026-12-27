#!/usr/bin/env node
// Isolated release qualification only. No external URL, credentials, or venue data.
import { createServer } from "node:http";
import { spawn, spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { performance } from "node:perf_hooks";
import { setTimeout as sleep } from "node:timers/promises";
import { createIdentity, persistIdentity, readIdentity, tokenDigest, AGENT_VERSION } from "../lib/gateway-agent.mjs";
import { cleanCandidate } from "./candidate-context.mjs";
import { decideSoak, parseSoakDuration, isFaultWindow } from "./soak-metrics.mjs";

const seconds=parseSoakDuration(process.argv.slice(2));
// Refuse dirty or unversioned runs: the release evidence must bind to a candidate.
const candidateSha=cleanCandidate();
const gatewayId="00000000-0000-4000-8000-000000000001";
const cli=fileURLToPath(new URL("../townstand-gateway.mjs",import.meta.url));
const root=mkdtempSync(join(tmpdir(),"townstand-soak-"));
const path=join(root,"identity.json");
const report={schemaVersion:1,candidateSha,candidateUnchanged:false,mode:"isolated-loopback",platform:process.platform,node:process.version,agentVersion:AGENT_VERSION,requestedSeconds:seconds,startedAt:new Date().toISOString(),elapsedSeconds:0,attempts:0,successes:0,injectedFailures:0,unexpectedRequests:0,recoveries:0,maxRecoveryMs:0,maxHealthyGapMs:0,maxHeartbeatGapMs:0,lastHeartbeatAgeMs:null,resourceSamples:0,peakRssKiB:0,peakCpuPercent:0,identityBytes:0,identityUnchanged:false,secretOutput:false,exitCode:null,earlyExit:false,interrupted:false};
let identity,child,done,server,start,lastSuccess=null,firstFailure=null;
let outputTail="",cancelled=false;
const stop=()=>{cancelled=true;};
process.once("SIGINT",stop);process.once("SIGTERM",stop);
function output(chunk){
 if(!identity)return;
 const value=outputTail+chunk.toString();
 if(value.includes(identity.token))report.secretOutput=true;
 outputTail=value.slice(-80);
}
function resources(){
 if(!child?.pid)return;
 // POSIX ps, no shell. Only numeric RSS/CPU, never process arguments.
 const r=spawnSync("ps",["-p",String(child.pid),"-o","rss=","-o","%cpu="],{encoding:"utf8",timeout:1500,env:{PATH:"/usr/bin:/bin",LC_ALL:"C"}});
 const [rss,cpu]=(r.stdout??"").trim().split(/\s+/).map(Number);
 if(r.status===0&&Number.isFinite(rss)&&rss>0&&Number.isFinite(cpu)&&cpu>=0){
  report.resourceSamples++;report.peakRssKiB=Math.max(report.peakRssKiB,rss);report.peakCpuPercent=Math.max(report.peakCpuPercent,cpu);
 }
}
try{
 server=createServer(async(req,res)=>{
  try{
   if(req.method!=="POST"||req.url!=="/api/integrations/gateways/heartbeat"||!identity||req.headers.authorization!=="Bearer "+identity.token){
    report.unexpectedRequests++;res.writeHead(401).end();return;
   }
   let size=0;const parts=[];
   for await(const chunk of req){size+=chunk.length;if(size>2048){report.unexpectedRequests++;res.writeHead(400).end();return;}parts.push(chunk);}
   const p=JSON.parse(Buffer.concat(parts).toString());
   if(!p||Object.keys(p).length!==4||p.gatewayId!==gatewayId||p.transport!=="ethernet"||p.version!==AGENT_VERSION||!Number.isInteger(p.uptimeSeconds)||p.uptimeSeconds<0){
    report.unexpectedRequests++;res.writeHead(400).end();return;
   }
   const now=performance.now()-start;
   report.attempts++;
   if(isFaultWindow(now,report.attempts)){
    report.injectedFailures++;firstFailure??=now;res.writeHead(503).end();return;
   }
   report.successes++;
   if(lastSuccess!==null){
    const gap=now-lastSuccess;report.maxHeartbeatGapMs=Math.max(report.maxHeartbeatGapMs,gap);
    if(firstFailure===null)report.maxHealthyGapMs=Math.max(report.maxHealthyGapMs,gap);
   }
   if(firstFailure!==null){report.recoveries++;report.maxRecoveryMs=Math.max(report.maxRecoveryMs,now-firstFailure);firstFailure=null;}
   lastSuccess=now;res.writeHead(200).end();
  }catch{report.unexpectedRequests++;if(!res.headersSent)res.writeHead(400);res.end();}
 });
 await new Promise((resolve,reject)=>{server.once("error",reject);server.listen(0,"127.0.0.1",resolve);});
 const origin="http://127.0.0.1:"+server.address().port;
 identity=createIdentity(origin,gatewayId);persistIdentity(path,identity);
 report.identityBytes=statSync(path).size;
 start=performance.now();
 child=spawn(process.execPath,[cli,"run"],{env:{NODE_ENV:"test",TOWNSTAND_GATEWAY_URL:origin,TOWNSTAND_GATEWAY_ID:gatewayId,TOWNSTAND_GATEWAY_IDENTITY:path,TOWNSTAND_GATEWAY_TRANSPORT:"ethernet"},stdio:["ignore","pipe","pipe"]});
 child.stdout.on("data",output);child.stderr.on("data",output);
 done=new Promise(resolve=>{child.once("error",()=>resolve({code:null}));child.once("close",code=>resolve({code}));});
 let exited=false,nextSample=0;done.then(()=>{exited=true;});
 // Real monotonic elapsed time: no accelerated sleep or simulated clock.
 while(performance.now()-start<seconds*1000&&!cancelled&&!exited){
  const elapsed=performance.now()-start;if(elapsed>=nextSample){resources();nextSample=elapsed+10000;}await sleep(Math.min(1000,Math.max(1,seconds*1000-(performance.now()-start))));
 }
 report.elapsedSeconds=(performance.now()-start)/1000;
 report.lastHeartbeatAgeMs=lastSuccess===null?null:performance.now()-start-lastSuccess;
 report.earlyExit=exited;report.interrupted=cancelled;
 if(!exited){
  child.kill("SIGTERM");
  // A hung child must never leave the host or report falsely green.
  const timeout=setTimeout(()=>child.kill("SIGKILL"),15000);
  try{report.exitCode=(await done).code;}finally{clearTimeout(timeout);}
 }else report.exitCode=(await done).code;
 const recovered=readIdentity(path);
 report.identityUnchanged=tokenDigest(recovered.token)===tokenDigest(identity.token)&&recovered.origin===identity.origin&&recovered.gatewayId===identity.gatewayId&&statSync(path).size===report.identityBytes;
}catch{report.earlyExit=true;}
finally{
 if(child&&child.exitCode===null&&child.signalCode===null){child.kill("SIGKILL");await done;}
 if(server?.listening){server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}
 rmSync(root,{recursive:true,force:true});process.removeListener("SIGINT",stop);process.removeListener("SIGTERM",stop);
}
report.finishedAt=new Date().toISOString();
try{report.candidateUnchanged=cleanCandidate()===candidateSha;}catch{/* Candidate changed or no longer clean. */}
const outcome=report.candidateUnchanged?decideSoak(report):{passed:false,qualification:"failed",reasons:["Candidate changed during soak."]};
console.log(JSON.stringify({...report,...outcome},null,2));
if(!outcome.passed)process.exitCode=1;
