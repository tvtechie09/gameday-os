import {test} from "node:test";
import assert from "node:assert/strict";
import {decideSoak,parseSoakDuration,isFaultWindow} from "../bridge/lab/soak-metrics.mjs";
const smoke={requestedSeconds:75,elapsedSeconds:75.1,interrupted:false,earlyExit:false,exitCode:0,unexpectedRequests:0,secretOutput:false,identityUnchanged:true,successes:3,recoveries:1,injectedFailures:1,maxRecoveryMs:2000,maxHealthyGapMs:30000,lastHeartbeatAgeMs:10000,resourceSamples:75,peakRssKiB:40000};
test("soak defaults to actual 24 hours, bounded smoke only, no arbitrary URL or flags",()=>{
 assert.equal(parseSoakDuration([]),86400);assert.equal(parseSoakDuration(["--seconds=75"]),75);
 for(const args of [["--seconds=0"],["--seconds=86401"],["--seconds=1.5"],["--url=https://example.test"],["--seconds=5","--seconds=6"]])assert.throws(()=>parseSoakDuration(args));
});
test("smoke evidence cannot qualify 24-hour release",()=>{
 assert.equal(decideSoak(smoke).qualification,"smoke-only-passed");
 assert.equal(decideSoak({...smoke,requestedSeconds:86400}).passed,false);
 assert.equal(decideSoak({...smoke,requestedSeconds:86400,elapsedSeconds:86400.1,successes:2800,recoveries:4,resourceSamples:8640}).qualification,"isolated-24h-soak-passed");
});
test("fail closed for truncated duration, interruption, early exit, credential leak, scope, missing resources or heartbeat gaps",()=>{
 for(const p of [{elapsedSeconds:74},{interrupted:true},{earlyExit:true},{exitCode:1},{unexpectedRequests:1},{secretOutput:true},{identityUnchanged:false},{resourceSamples:0},{successes:0},{recoveries:0},{maxRecoveryMs:150001},{maxHealthyGapMs:45001},{lastHeartbeatAgeMs:75001}])assert.equal(decideSoak({...smoke,...p}).passed,false);
});
test("fault injection is bounded, repeatable, and confined to simulator",()=>{
 assert.equal(isFaultWindow(0,1),true);assert.equal(isFaultWindow(2000,2),false);assert.equal(isFaultWindow(21600000,720),true);assert.equal(isFaultWindow(21690001,725),false);
});
