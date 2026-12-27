// Software-only controlled pilot: guard is opt-in and never grants access.
// Configuration must be verified against the provider by an authorized operator.
type Env=Record<string,string|undefined>;
const ref=/^[a-z0-9]{20}$/;
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function isProtectedPreviewOrigin(value:string|undefined){
 try{const u=new URL(value??"");return u.protocol==="https:"&&u.origin===value&&u.hostname.endsWith(".vercel.app")&&u.hostname!=="vercel.app"&&!u.port&&!u.username&&!u.password;}catch{return false;}
}
export function controlledPilotEnabled(env:Env=process.env){return ["TOWNSTAND_CONTROLLED_PILOT","TOWNSTAND_PILOT_STAGING_REF","TOWNSTAND_PILOT_PRODUCTION_REF","TOWNSTAND_PILOT_ORIGIN","TOWNSTAND_PILOT_GIT_BRANCH","TOWNSTAND_PILOT_CANDIDATE_SHA","TOWNSTAND_PILOT_ORG_ID","TOWNSTAND_PILOT_ACTOR_ID"].some(key=>env[key]!==undefined);}
export function pilotPreflight(env:Env){
 const blockers:string[]=[];
 if(env.TOWNSTAND_CONTROLLED_PILOT!=="software-only")blockers.push("software-only-mode");
 if(env.NODE_ENV!=="production"||env.VERCEL_ENV!=="preview")blockers.push("protected-preview-environment");
 if((env.NEXT_PUBLIC_ENABLE_DEV_LOGIN&&env.NEXT_PUBLIC_ENABLE_DEV_LOGIN!=="false")||(env.PILOT_PREVIEW&&env.PILOT_PREVIEW!=="false"))blockers.push("demo-login-disabled");
 const stage=env.TOWNSTAND_PILOT_STAGING_REF??"",prod=env.TOWNSTAND_PILOT_PRODUCTION_REF??"";
 if(!ref.test(stage)||!ref.test(prod)||stage===prod||env.NEXT_PUBLIC_SUPABASE_URL!=="https://"+stage+".supabase.co")blockers.push("distinct-staging-database");
 const previewOrigins=[env.VERCEL_URL,env.VERCEL_BRANCH_URL].filter(Boolean).map(host=>"https://"+host);
 if(!isProtectedPreviewOrigin(env.NEXT_PUBLIC_APP_URL)||env.NEXT_PUBLIC_APP_URL!==env.TOWNSTAND_PILOT_ORIGIN||!previewOrigins.includes(env.NEXT_PUBLIC_APP_URL!)||env.NEXT_PUBLIC_APP_URL==="https://"+env.VERCEL_PROJECT_PRODUCTION_URL)blockers.push("exact-preview-origin");
 if(!env.TOWNSTAND_PILOT_GIT_BRANCH||env.TOWNSTAND_PILOT_GIT_BRANCH!==env.VERCEL_GIT_COMMIT_REF||!env.TOWNSTAND_PILOT_GIT_BRANCH.startsWith("feature/ts-venue-onb-")||!(/^[0-9a-f]{40}$/).test(env.TOWNSTAND_PILOT_CANDIDATE_SHA??"")||env.TOWNSTAND_PILOT_CANDIDATE_SHA!==env.VERCEL_GIT_COMMIT_SHA)blockers.push("exact-candidate-branch");
 if(!uuid.test(env.TOWNSTAND_PILOT_ORG_ID??"")||!uuid.test(env.TOWNSTAND_PILOT_ACTOR_ID??""))blockers.push("synthetic-operator-scope");
 if(!env.NEXT_PUBLIC_SUPABASE_ANON_KEY||!env.SUPABASE_SERVICE_ROLE_KEY||env.NEXT_PUBLIC_SUPABASE_ANON_KEY===env.SUPABASE_SERVICE_ROLE_KEY)blockers.push("separate-server-credentials");
 if(env.CRON_SECRET||env.WEATHER_CRON_SECRET)blockers.push("weather-cron-disabled");
 return {status:blockers.length?"blocked":"configuration-consistent",blockers,productionAuthorized:false};
}
export function assertControlledPilotEnvironment(env:Env=process.env){
 if(controlledPilotEnabled(env)&&pilotPreflight(env).blockers.length)throw Error("Controlled pilot unavailable.");
}
export function assertControlledPilotActor(scope:{organizationId:string;actorId:string;scopeType:string;isImpersonating:boolean},env:Env=process.env){
 if(!controlledPilotEnabled(env))return;
 assertControlledPilotEnvironment(env);
 if(scope.scopeType!=="organization"||scope.isImpersonating||scope.organizationId!==env.TOWNSTAND_PILOT_ORG_ID||scope.actorId!==env.TOWNSTAND_PILOT_ACTOR_ID)throw Error("Controlled pilot scope unavailable.");
}
export function assertGatewayAllowed(env:Env=process.env){
 if(controlledPilotEnabled(env))throw Error("Gateway operations disabled in software-only pilot.");
}
