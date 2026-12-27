import { decideSoak } from "./soak-metrics.mjs";
export const profiles=["software-only","gateway-health","read-only-integration"];
const shaPattern=/^[0-9a-f]{40}$/;
const common={
 ci:"engineering",stagingIsolation:"security",tenantAuthorization:"security",abuseControls:"security",mobileIos:"qa",mobileAndroid:"qa",
 noTechOnboarding:"qa",inventoryAndZones:"qa",publicationAndRollback:"engineering",privacyAndRetention:"security",
 operatorRunbook:"engineering",venueAcceptance:"venue-owner",qaSignoff:"qa",securitySignoff:"security",releaseReview:"release-manager"
};
const gateway={soak24h:"qa",macosCompatibility:"qa",physicalPower:"qa",physicalNetwork:"qa",gatewayRevocation:"security",permanentInstallation:"venue-owner"};
const integration={vendorPermission:"venue-owner",readOnlyProtocol:"engineering",sourceAuthority:"security"};
const plain=v=>v!==null&&typeof v==="object"&&!Array.isArray(v);
const exact=(v,keys)=>plain(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
const count=v=>Number.isSafeInteger(v)&&v>=0;
const finite=v=>typeof v==="number"&&Number.isFinite(v)&&v>=0;
const reference=v=>typeof v==="string"&&/^[A-Za-z0-9][A-Za-z0-9_.-]{0,95}$/.test(v);
export function requiredGates(profile){
 if(!profiles.includes(profile))throw Error("Invalid pilot profile.");
 return {...common,...(profile==="software-only"?{}:gateway),...(profile==="read-only-integration"?integration:{})};
}
export function createManifest(profile,candidateSha){
 if(typeof candidateSha!=="string"||!shaPattern.test(candidateSha))throw Error("Candidate SHA required.");
 const gates=requiredGates(profile);
 return {schemaVersion:1,profile,candidateSha,environment:"isolated-staging",checks:Object.keys(gates).map(id=>({id,status:"pending",evidence:null}))};
}
function validCi(d){
 if(!exact(d,["workflowRunId","tests","passed","failed","skipped","cancelled","auditVulnerabilities","install","lint","typecheck","build","postgresql"]))return false;
 return typeof d.workflowRunId==="string"&&/^[1-9][0-9]{0,19}$/.test(d.workflowRunId)&&count(d.tests)&&d.tests>=570&&d.passed===d.tests&&d.failed===0&&d.skipped===0&&d.cancelled===0&&d.auditVulnerabilities===0&&["install","lint","typecheck","build","postgresql"].every(k=>d[k]===true);
}
function validSoak(d,sha){
 if(!plain(d)||d.schemaVersion!==1||d.mode!=="isolated-loopback"||d.candidateSha!==sha||d.candidateUnchanged!==true||d.requestedSeconds!==86400||d.qualification!=="isolated-24h-soak-passed"||d.passed!==true)return false;
 if(!["elapsedSeconds","maxRecoveryMs","maxHealthyGapMs","lastHeartbeatAgeMs","peakRssKiB"].every(k=>finite(d[k])))return false;
 if(!["successes","recoveries","injectedFailures","resourceSamples","unexpectedRequests","attempts"].every(k=>count(d[k])))return false;
 if(d.attempts!==d.successes+d.injectedFailures||d.recoveries>d.injectedFailures||d.recoveries>d.successes)return false;
 if(d.interrupted!==false||d.earlyExit!==false||d.exitCode!==0||d.secretOutput!==false||d.identityUnchanged!==true)return false;
 if(!["linux","darwin"].includes(d.platform)||typeof d.startedAt!=="string"||typeof d.finishedAt!=="string")return false;
 const elapsed=Date.parse(d.finishedAt)-Date.parse(d.startedAt);
 if(!Number.isFinite(elapsed)||elapsed<86400000||Math.abs(elapsed-d.elapsedSeconds*1000)>60000)return false;
 return decideSoak(d).qualification==="isolated-24h-soak-passed";
}
function validEvidence(e,role,sha,id,now){
 if(!exact(e,["candidateSha","reference","reviewerRole","recordedAt","details"])||e.candidateSha!==sha||e.reviewerRole!==role||!reference(e.reference))return false;
 if(typeof e.recordedAt!=="string"||!/^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}(?:\.[0-9]{3})?Z$/.test(e.recordedAt))return false;
 const at=Date.parse(e.recordedAt);if(!Number.isFinite(at)||at>now||now-at>30*86400000)return false;
 if(id==="ci")return validCi(e.details);
 if(id==="soak24h")return validSoak(e.details,sha);
 return e.details===null;
}
// Advisory gate only: no provider call, write, deployment, or authentication of reviewers.
// All evidence is locally supplied; a human must independently verify provenance.
export function evaluatePilot(manifest,expectedSha,now=Date.now()){
 if(typeof expectedSha!=="string"||!shaPattern.test(expectedSha)||!finite(now))throw Error("Invalid evaluation context.");
 if(!exact(manifest,["schemaVersion","profile","candidateSha","environment","checks"])||manifest.schemaVersion!==1||manifest.candidateSha!==expectedSha||manifest.environment!=="isolated-staging"||!Array.isArray(manifest.checks))throw Error("Invalid or mismatched manifest.");
 const required=requiredGates(manifest.profile),records=new Map();
 if(manifest.checks.length>Object.keys(required).length)throw Error("Unexpected or duplicate gate.");
 for(const check of manifest.checks){
  if(!exact(check,["id","status","evidence"])||typeof check.id!=="string"||!Object.hasOwn(required,check.id)||records.has(check.id)||!["pending","failed","passed"].includes(check.status))throw Error("Invalid or duplicate gate.");
  records.set(check.id,check);
 }
 const gates=Object.entries(required).map(([id,role])=>{
  const record=records.get(id);
  if(!record||record.status==="pending")return {id,status:"pending"};
  if(record.status==="failed")return {id,status:"failed"};
  return {id,status:validEvidence(record.evidence,role,expectedSha,id,now)?"evidence-present":"invalid-evidence"};
 });
 const blockers=gates.filter(g=>g.status!=="evidence-present");
 return {schemaVersion:1,candidateSha:expectedSha,profile:manifest.profile,environment:"isolated-staging",status:blockers.length?"blocked":"ready-for-independent-review",gates,blockerCount:blockers.length,productionAuthorized:false};
}
