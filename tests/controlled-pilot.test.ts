import {test} from "node:test";
import assert from "node:assert/strict";
import {pilotPreflight,controlledPilotEnabled,assertControlledPilotEnvironment,assertControlledPilotActor,assertGatewayAllowed} from "../src/lib/controlled-pilot.ts";
const org="00000000-0000-4000-8000-000000000001",actor="00000000-0000-4000-8000-000000000002";
const stage="a".repeat(20),production="b".repeat(20),origin="https://fictional-protected-preview.vercel.app";
const env={TOWNSTAND_CONTROLLED_PILOT:"software-only",NODE_ENV:"production",VERCEL_ENV:"preview",TOWNSTAND_PILOT_STAGING_REF:stage,TOWNSTAND_PILOT_PRODUCTION_REF:production,NEXT_PUBLIC_SUPABASE_URL:"https://"+stage+".supabase.co",TOWNSTAND_PILOT_ORIGIN:origin,NEXT_PUBLIC_APP_URL:origin,VERCEL_URL:"fictional-protected-preview.vercel.app",TOWNSTAND_PILOT_GIT_BRANCH:"feature/ts-venue-onb-01l",VERCEL_GIT_COMMIT_REF:"feature/ts-venue-onb-01l",TOWNSTAND_PILOT_CANDIDATE_SHA:"c".repeat(40),VERCEL_GIT_COMMIT_SHA:"c".repeat(40),TOWNSTAND_PILOT_ORG_ID:org,TOWNSTAND_PILOT_ACTOR_ID:actor,NEXT_PUBLIC_SUPABASE_ANON_KEY:"synthetic-anon",SUPABASE_SERVICE_ROLE_KEY:"synthetic-service",NEXT_PUBLIC_ENABLE_DEV_LOGIN:"false",PILOT_PREVIEW:"false"};
test("software-only pilot config consistent but never production authorization",()=>{
 const r=pilotPreflight(env);assert.equal(r.status,"configuration-consistent");assert.equal(r.productionAuthorized,false);assert.doesNotThrow(()=>assertControlledPilotEnvironment(env));
 assert.equal(pilotPreflight({...env,VERCEL_URL:"generated-deployment.vercel.app",VERCEL_BRANCH_URL:"fictional-protected-preview.vercel.app"}).status,"configuration-consistent");
 assert.ok(!JSON.stringify(r).includes("synthetic-service"));assert.ok(!JSON.stringify(r).includes(stage));
});
test("deny missing, Production, unverified target, custom domain, demo and cron settings",()=>{
 for(const patch of [{VERCEL_ENV:"production"},{NODE_ENV:"development"},{TOWNSTAND_PILOT_PRODUCTION_REF:stage},{NEXT_PUBLIC_SUPABASE_URL:"https://"+production+".supabase.co"},{NEXT_PUBLIC_SUPABASE_URL:"https://"+stage+".supabase.co/path"},{NEXT_PUBLIC_SUPABASE_URL:"https://"+stage+".supabase.co.evil.test"},{NEXT_PUBLIC_APP_URL:"https://townstand.io"},{VERCEL_URL:"other.vercel.app"},{TOWNSTAND_PILOT_ORIGIN:undefined},{VERCEL_PROJECT_PRODUCTION_URL:"fictional-protected-preview.vercel.app"},{VERCEL_GIT_COMMIT_REF:"main"},{VERCEL_GIT_COMMIT_SHA:"d".repeat(40)},{NEXT_PUBLIC_ENABLE_DEV_LOGIN:"true"},{PILOT_PREVIEW:"true"},{CRON_SECRET:"fixture"},{WEATHER_CRON_SECRET:"fixture"},{SUPABASE_SERVICE_ROLE_KEY:"synthetic-anon"},{TOWNSTAND_PILOT_ORG_ID:undefined},{TOWNSTAND_CONTROLLED_PILOT:"gateway-health"}]){
  const bad={...env,...patch};assert.equal(pilotPreflight(bad).status,"blocked");assert.throws(()=>assertControlledPilotEnvironment(bad));
 }
 assert.equal(pilotPreflight({}).status,"blocked");
});
test("only approved synthetic organization and actor; no platform or impersonation",()=>{
 const scope={organizationId:org,actorId:actor,scopeType:"organization",isImpersonating:false};
 assert.doesNotThrow(()=>assertControlledPilotActor(scope,env));
 for(const change of [{organizationId:actor},{actorId:org},{scopeType:"platform"},{isImpersonating:true}])assert.throws(()=>assertControlledPilotActor({...scope,...change},env));
 assert.throws(()=>assertControlledPilotActor(scope,{...env,VERCEL_ENV:"production"}));
});
test("gateway prohibited in any enabled pilot mode; legacy non-pilot behavior unchanged",()=>{
 assert.throws(()=>assertGatewayAllowed(env));assert.throws(()=>assertGatewayAllowed({TOWNSTAND_CONTROLLED_PILOT:"invalid"}));
 assert.equal(controlledPilotEnabled({}),false);assert.doesNotThrow(()=>assertControlledPilotEnvironment({}));
 assert.doesNotThrow(()=>assertGatewayAllowed({}));
});
