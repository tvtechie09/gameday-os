import {test} from "node:test";
import assert from "node:assert/strict";
import {createManifest,evaluatePilot,requiredGates,type Profile,type Manifest} from "../bridge/lab/pilot-certification.mjs";
const sha="a".repeat(40),other="b".repeat(40),now=Date.parse("2026-12-27T12:00:00Z"),recordedAt="2026-12-27T11:00:00Z";
const syntheticCi={workflowRunId:"123456",tests:580,passed:580,failed:0,skipped:0,cancelled:0,auditVulnerabilities:0,install:true,lint:true,typecheck:true,build:true,postgresql:true};
const syntheticSoak={schemaVersion:1,mode:"isolated-loopback",candidateSha:sha,candidateUnchanged:true,requestedSeconds:86400,elapsedSeconds:86400.1,qualification:"isolated-24h-soak-passed",passed:true,platform:"darwin",startedAt:"2026-12-26T10:00:00Z",finishedAt:"2026-12-27T10:00:00.100Z",attempts:2810,successes:2800,injectedFailures:10,recoveries:4,maxRecoveryMs:50000,maxHealthyGapMs:30030,lastHeartbeatAgeMs:10000,resourceSamples:8600,peakRssKiB:50000,unexpectedRequests:0,interrupted:false,earlyExit:false,exitCode:0,secretOutput:false,identityUnchanged:true};
function fullySynthetic(profile:Profile):Manifest{
 const m=createManifest(profile,sha);
 m.checks=m.checks.map(c=>({...c,status:"passed" as const,evidence:{candidateSha:sha,reference:"SYNTHETIC-TEST-"+c.id,reviewerRole:requiredGates(profile)[c.id],recordedAt,details:c.id==="ci"?syntheticCi:c.id==="soak24h"?syntheticSoak:null}}));
 return m;
}
function mutate(m:Manifest,id:string,patch:Record<string,unknown>){
 const gate=m.checks.find(c=>c.id===id);assert.ok(gate);
 gate.evidence={...(gate.evidence as Record<string,unknown>),...patch};
 return m;
}
test("blank manifests block all three pilot profiles; software-only does not require gateway",()=>{
 for(const p of ["software-only","gateway-health","read-only-integration"] as const){
  const m=createManifest(p,sha);const r=evaluatePilot(m,sha,now);assert.equal(r.status,"blocked");assert.equal(r.blockerCount,Object.keys(requiredGates(p)).length);assert.equal(r.productionAuthorized,false);
 }
 assert.ok(!Object.hasOwn(requiredGates("software-only"),"soak24h"));
 assert.ok(Object.hasOwn(requiredGates("gateway-health"),"physicalNetwork"));
 assert.ok(Object.hasOwn(requiredGates("read-only-integration"),"vendorPermission"));
});
test("all synthetic scope-specific evidence can only become ready for independent review, not production",()=>{
 for(const p of ["software-only","gateway-health","read-only-integration"] as const){
  const r=evaluatePilot(fullySynthetic(p),sha,now);assert.equal(r.status,"ready-for-independent-review");assert.equal(r.productionAuthorized,false);
 }
 const m=fullySynthetic("read-only-integration");m.checks=m.checks.filter(c=>c.id!=="vendorPermission");assert.equal(evaluatePilot(m,sha,now).status,"blocked");
});
test("reject duplicate unknown gates, wrong candidate or production environment",()=>{
 const m=fullySynthetic("software-only");
 assert.throws(()=>evaluatePilot(m,other,now));
 assert.throws(()=>evaluatePilot({...m,environment:"production"},sha,now));
 assert.throws(()=>evaluatePilot({...m,checks:[...m.checks,m.checks[0]]},sha,now));
 assert.throws(()=>evaluatePilot({...m,checks:[{id:"__proto__",status:"passed",evidence:null}]},sha,now));
 assert.throws(()=>evaluatePilot({...m,profile:"unknown"},sha,now));
});
test("failed, missing, stale, wrong-role and mismatched evidence cannot pass",()=>{
 const m=fullySynthetic("gateway-health");
 for(const patch of [{candidateSha:other},{reviewerRole:"engineering"},{recordedAt:"2026-10-01T00:00:00Z"},{recordedAt:"2027-01-01T00:00:00Z"},{reference:"https://example.test/secret"}]){
  assert.equal(evaluatePilot(mutate(fullySynthetic("gateway-health"),"physicalPower",patch),sha,now).status,"blocked");
 }
 m.checks.find(c=>c.id==="mobileIos")!.status="failed";
 assert.equal(evaluatePilot(m,sha,now).status,"blocked");
});
test("CI evidence must show complete baseline, zero failures/skips and zero vulnerabilities",()=>{
 for(const patch of [{failed:1},{skipped:1},{auditVulnerabilities:1},{tests:1,passed:1},{postgresql:false},{passed:579}]){
  assert.equal(evaluatePilot(mutate(fullySynthetic("software-only"),"ci",{details:{...syntheticCi,...patch}}),sha,now).status,"blocked");
 }
});
test("reject short smoke, stale candidate, changed checkout, malformed and inconsistent 24-hour reports",()=>{
 for(const patch of [{requestedSeconds:75,qualification:"smoke-only-passed"},{candidateSha:other},{candidateUnchanged:false},{elapsedSeconds:75},{maxRecoveryMs:undefined},{unexpectedRequests:1},{secretOutput:true},{attempts:2},{finishedAt:"2026-12-26T10:01:00Z"}]){
  assert.equal(evaluatePilot(mutate(fullySynthetic("gateway-health"),"soak24h",{details:{...syntheticSoak,...patch}}),sha,now).status,"blocked");
 }
});
test("report omits reviewer references and raw evidence",()=>{
 const r=evaluatePilot(fullySynthetic("software-only"),sha,now);
 assert.ok(!JSON.stringify(r).includes("SYNTHETIC-TEST"));assert.ok(!JSON.stringify(r).includes("workflowRunId"));
});
