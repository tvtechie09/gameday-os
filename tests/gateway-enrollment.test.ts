import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync,rmSync,chmodSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { gatewayHealth,hashGatewayToken,makeGatewayClaim,parseGatewayClaim,parseGatewayHeartbeat,readBearer,readGatewayJson } from "../src/lib/gateway-enrollment.ts";
import { createIdentity,gatewayOrigin,heartbeatPayload,nextHeartbeatDelay,persistIdentity,postGateway,readIdentity,tokenDigest } from "../bridge/lib/gateway-agent.mjs";
const id="00000000-0000-4000-8000-000000000001";
test("high entropy pairing and device credentials are separate and hashes agree",()=>{
 const c=makeGatewayClaim(),i=createIdentity("https://example.test",id);
 assert.match(c.code,/^[A-Za-z0-9_-]{43}$/);assert.notEqual(c.code,i.token);assert.equal(c.hash,hashGatewayToken(c.code));assert.equal(tokenDigest(i.token),hashGatewayToken(i.token));
 assert.equal(readBearer("Bearer "+c.code),c.code);assert.equal(readBearer("Bearer invalid"),null);
 assert.deepEqual(parseGatewayClaim({gatewayId:id,deviceTokenHash:tokenDigest(i.token)}),{gatewayId:id,deviceTokenHash:tokenDigest(i.token)});
 assert.throws(()=>parseGatewayClaim({gatewayId:id,deviceTokenHash:c.hash,fieldId:id}));
});
test("reject cross-scope payloads, device commands and unbounded telemetry",()=>{
 const i=createIdentity("https://example.test",id);const p=heartbeatPayload(i,"cellular",123);
 assert.deepEqual(parseGatewayHeartbeat(p),p);
 for(const bad of [{...p,fieldId:id},{...p,ipAddress:"private"},{...p,command:"scan"},{...p,transport:"ssid"},{...p,version:"secret/value"},{...p,uptimeSeconds:-1},{...p,uptimeSeconds:2.5}])assert.throws(()=>parseGatewayHeartbeat(bad));
});
test("bounded JSON stream rejects oversized or alternate content",async()=>{
 const headers={"content-type":"application/json"};
 assert.deepEqual(await readGatewayJson(new Request("https://example.test",{method:"POST",headers,body:'{"ok":true}'})),{ok:true});
 await assert.rejects(readGatewayJson(new Request("https://example.test",{method:"POST",headers,body:"x".repeat(2049)})));
 await assert.rejects(readGatewayJson(new Request("https://example.test",{method:"POST",body:"{}"})));
});
test("health is derived from receive time, pairing expiry, and revocation",()=>{
 const now=Date.now();const at=(delta:number)=>new Date(now+delta).toISOString();
 assert.equal(gatewayHealth("pending",null,at(1000),now),"awaiting_pairing");
 assert.equal(gatewayHealth("pending",null,at(-1),now),"pairing_expired");
 assert.equal(gatewayHealth("active",null,null,now),"awaiting_heartbeat");
 assert.equal(gatewayHealth("active",at(-119000),null,now),"reporting");
 assert.equal(gatewayHealth("active",at(-121000),null,now),"offline");
 assert.equal(gatewayHealth("active",at(1000),null,now),"offline");
 assert.equal(gatewayHealth("revoked",at(-1),null,now),"revoked");
});
test("gateway credential file disallows replacement and broad access",()=>{
 const dir=mkdtempSync(join(tmpdir(),"gateway-fictional-"));const path=join(dir,"identity.json");
 try{const i=createIdentity("https://example.test",id);persistIdentity(path,i);assert.deepEqual(readIdentity(path),i);assert.throws(()=>persistIdentity(path,i));chmodSync(path,0o644);assert.throws(()=>readIdentity(path));}
 finally{rmSync(dir,{recursive:true,force:true});}
});
test("HTTPS and exact endpoint, no redirect or credentials in URL",async()=>{
 for(const bad of ["http://example.test","https://name:pass@example.test","https://example.test/api","https://example.test/?a=b","https://example.test/#secret"])assert.throws(()=>gatewayOrigin(bad));
 assert.equal(gatewayOrigin("http://localhost:3000"),"http://localhost:3000");
 const i=createIdentity("https://example.test",id);
 const status=await postGateway(i,"heartbeat",heartbeatPayload(i,"ethernet",2),i.token,async(url,options)=>{
  assert.equal(url,"https://example.test/api/integrations/gateways/heartbeat");assert.equal(options?.redirect,"error");assert.equal((options?.headers as Record<string,string>).authorization,"Bearer "+i.token);
  assert.ok(!String(options?.body).includes(i.token));return new Response(null,{status:200});
 });
 assert.equal(status,200);assert.equal(nextHeartbeatDelay(30000,false),60000);assert.equal(nextHeartbeatDelay(60000,false),60000);assert.equal(nextHeartbeatDelay(60000,true),30000);
});
