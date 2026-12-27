import {test} from "node:test";
import assert from "node:assert/strict";
import {createServer} from "node:http";
import {spawn} from "node:child_process";
import {mkdtempSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {fileURLToPath} from "node:url";
import {createIdentity,persistIdentity,readIdentity,runHeartbeatLoop,tokenDigest} from "../bridge/lib/gateway-agent.mjs";
const gatewayId="00000000-0000-4000-8000-000000000001";
const cli=fileURLToPath(new URL("../bridge/townstand-gateway.mjs",import.meta.url));

test("24-hour virtual clock: outages use bounded backoff with no replay, recover and stop on revocation",async()=>{
 const day=86400000;let clock=0,attempts=0,retries=0;const delays:number[]=[];
 const controller=new AbortController();
 const result=await runHeartbeatLoop(async()=>{
  attempts++;
  if(clock>=day)return 401;
  // First five minutes disconnected, another outage midday.
  if(clock<300000||clock>=43200000&&clock<43500000)throw Error("Synthetic offline");
  return 200;
 },async delay=>{assert.ok(delay>=1000&&delay<=60000);delays.push(delay);clock+=delay;},()=>{retries++;},controller.signal);
 assert.equal(result,"revoked");assert.ok(clock>=day&&clock<day+60000);
 assert.ok(attempts>2700&&attempts<3000);assert.ok(retries>5);
 assert.ok(delays.includes(60000));assert.equal(delays.at(-1),30000);
 assert.equal(attempts,delays.length+1);
});
test("abort while asleep stops loop, and rejected credentials never retry",async()=>{
 const controller=new AbortController();let count=0;
 assert.equal(await runHeartbeatLoop(async()=>{count++;return 200;},async()=>{controller.abort();throw Error("Aborted");},undefined,controller.signal),"stopped");
 assert.equal(count,1);
 assert.equal(await runHeartbeatLoop(async()=>403,async()=>{throw Error("Unexpected retry");}),"revoked");
});
test("real loopback CLI: lost claim response recovers durable identity; transport restart, outage retry and revocation", {timeout:20000},async t=>{
 const root=mkdtempSync(join(tmpdir(),"townstand-01i-"));const path=join(root,"identity.json");
 const claim="a".repeat(43);
 let hash="",claimCount=0,revoked=false,firstOutage=true;
 const transports:string[]=[];
 const server=createServer(async(req,res)=>{
  const parts:Buffer[]=[];for await(const data of req)parts.push(data);
  const p=JSON.parse(Buffer.concat(parts).toString()) as {gatewayId:string;deviceTokenHash?:string;transport?:string};
  const token=req.headers.authorization?.slice(7)??"";
  if(p.gatewayId!==gatewayId){res.writeHead(401).end();return;}
  if(req.url==="/api/integrations/gateways/claim"&&token===claim&&!hash&&p.deviceTokenHash){
   hash=p.deviceTokenHash;claimCount++;
   // Server committed claim but network response lost.
   req.socket.destroy();return;
  }
  if(req.url!=="/api/integrations/gateways/heartbeat"||!hash||tokenDigest(token)!==hash||revoked){res.writeHead(401).end();return;}
  if(p.transport==="wifi"&&firstOutage){firstOutage=false;res.writeHead(503).end();return;}
  transports.push(p.transport??"");
  res.writeHead(200).end();
 });
 await new Promise<void>(resolve=>server.listen(0,"127.0.0.1",resolve));
 t.after(async()=>{server.closeAllConnections();await new Promise<void>(resolve=>server.close(()=>resolve()));rmSync(root,{recursive:true,force:true});});
 const address=server.address();assert.ok(address&&typeof address==="object");const origin="http://127.0.0.1:"+address.port;
 const start=(mode:string,transport:string,override:Record<string,string>={})=>{
  const child=spawn(process.execPath,[cli,mode],{env:{NODE_ENV:"test",TOWNSTAND_GATEWAY_URL:origin,TOWNSTAND_GATEWAY_ID:gatewayId,TOWNSTAND_GATEWAY_IDENTITY:path,TOWNSTAND_GATEWAY_TRANSPORT:transport,...override},stdio:["pipe","pipe","pipe"]});
  let output="";child.stdout.on("data",d=>{output+=d;});child.stderr.on("data",d=>{output+=d;});
  child.stdin.on("error",()=>{});child.stdin.end(mode==="enroll"?claim:"");
  const done=new Promise<{code:number|null;output:string}>((resolve,reject)=>{child.once("error",reject);child.once("close",code=>resolve({code,output}));});
  t.after(()=>{if(child.exitCode===null&&child.signalCode===null)child.kill("SIGKILL");});
  return {child,done};
 };
 const first=await start("enroll","ethernet").done;
 assert.equal(first.code,1);assert.equal(claimCount,1);
 const prior=readIdentity(path,{durable:true});
 assert.equal(tokenDigest(prior.token),hash);
 const recovered=await start("enroll","ethernet").done;
 assert.equal(recovered.code,0);assert.equal(claimCount,1);assert.equal(readIdentity(path).token,prior.token);
 const before=transports.length;
 const agent=start("run","wifi");
 const until=Date.now()+9000;
 while(transports.length===before&&Date.now()<until)await new Promise(r=>setTimeout(r,50));
 assert.equal(transports.at(-1),"wifi");assert.equal(firstOutage,false);
 agent.child.kill("SIGTERM");assert.equal((await agent.done).code,0);
 const cell=start("run","cellular");const limit=Date.now()+5000;
 while(transports.at(-1)!=="cellular"&&Date.now()<limit)await new Promise(r=>setTimeout(r,50));
 assert.equal(transports.at(-1),"cellular");cell.child.kill("SIGTERM");assert.equal((await cell.done).code,0);
 const mismatch=await start("run","wifi",{TOWNSTAND_GATEWAY_ID:"00000000-0000-4000-8000-000000000002"}).done;
 assert.equal(mismatch.code,1);
 revoked=true;const denied=await start("run","cellular").done;assert.equal(denied.code,1);
 for(const output of [first.output,recovered.output,mismatch.output,denied.output])assert.ok(!output.includes(claim)&&!output.includes(prior.token));
});
test("durable storage still allows 01H discovery authentication and rejects arbitrary endpoints",async()=>{
 const {postGateway}=await import("../bridge/lib/gateway-agent.mjs");
 const i=createIdentity("https://example.test",gatewayId);
 const post=async(url:RequestInfo|URL)=>{assert.equal(url,"https://example.test/api/integrations/gateways/discovery");return new Response(null,{status:200});};
 assert.equal(await postGateway(i,"discovery",{gatewayId:i.gatewayId,step:"start"},i.token,post),200);
 await assert.rejects(postGateway(i,"other",{},i.token,post));
});
