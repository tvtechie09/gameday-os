import {test} from "node:test";
import assert from "node:assert/strict";
import {parseLocalTarget,runApprovedDiscovery} from "../bridge/lib/gateway-discovery.mjs";
import {parseDiscoveryStep,discoveryRecommendation} from "../src/lib/gateway-discovery.ts";
const id="00000000-0000-4000-8000-000000000001";
const target={jobId:id,host:"192.168.1.20",port:8080,authorized:true};
const identity={gatewayId:id,token:"fictional",origin:"https://example.test"};
test("strict local exact private target; no subnet, public, localhost, DNS, or unapproved scan",()=>{
 assert.deepEqual(parseLocalTarget(target),{jobId:id,host:target.host,port:8080});
 for(const host of ["192.168.1.0/24","192.168.1.255","192.168.1.0","169.254.169.254","127.0.0.1","8.8.8.8","example.test","::1","172.32.0.1","192.168.1.01"])assert.throws(()=>parseLocalTarget({...target,host}));
 for(const p of [{...target,authorized:false},{...target,port:0},{...target,port:65536},{...target,port:"80"},{...target,extra:"x"}])assert.throws(()=>parseLocalTarget(p));
});
test("deny network access before server grants single-use approval",async()=>{
 let calls=0;
 assert.equal(await runApprovedDiscovery(identity,target,async()=>401,async()=>{calls++;return "reachable";}),false);
 assert.equal(calls,0);
});
test("one probe after approval, cloud only receives opaque IDs and bounded result",async()=>{
 const steps:unknown[]=[];let calls=0;
 assert.equal(await runApprovedDiscovery(identity,target,async(_i,op,payload)=>{assert.equal(op,"discovery");steps.push(payload);return 200;},async p=>{calls++;assert.equal(p.host,target.host);return "reachable";}),true);
 assert.equal(calls,1);
 assert.deepEqual(steps,[{gatewayId:id,jobId:id,step:"start"},{gatewayId:id,jobId:id,step:"reachable"}]);
 assert.ok(!JSON.stringify(steps).includes(target.host));
});
test("discovery API rejects address, tokens, vendor commands and unexpected result",()=>{
 const p={gatewayId:id,jobId:id,step:"start"};
 assert.deepEqual(parseDiscoveryStep(p),p);
 for(const bad of [{...p,host:"192.168.1.10"},{...p,token:"x"},{...p,step:"scan"},{...p,jobId:"x"}])assert.throws(()=>parseDiscoveryStep(bad));
 assert.match(discoveryRecommendation("scoreboard","reachable"),/read-only/);
 assert.match(discoveryRecommendation("camera","reachable"),/exclude security video/);
 assert.match(discoveryRecommendation("audio","unreachable"),/do not infer equipment absence/);
});
