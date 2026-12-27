import { controlledPilotEnabled } from "@/lib/controlled-pilot";
import { NextResponse } from "next/server";
import { getSupabaseAdminClient } from "@/lib/supabase/server";
import { hashGatewayToken,readBearer,readGatewayJson } from "@/lib/gateway-enrollment";
import { parseDiscoveryStep } from "@/lib/gateway-discovery";
export const dynamic="force-dynamic";
export const runtime="nodejs";
function reply(status:number){return NextResponse.json({ok:status===200},{status,headers:{"Cache-Control":"no-store"}});}
export async function POST(request:Request){
 if(controlledPilotEnabled())return reply(403);
 const bearer=readBearer(request.headers.get("authorization"));
 if(!bearer)return reply(401);
 let p:ReturnType<typeof parseDiscoveryStep>;
 try{p=parseDiscoveryStep(await readGatewayJson(request));}catch{return reply(400);}
 try{
  const {data,error}=await getSupabaseAdminClient().rpc("gateway_discovery_step",{p_gateway:p.gatewayId,p_token_hash:hashGatewayToken(bearer),p_job:p.jobId,p_step:p.step});
  return reply(error?503:data?200:401);
 }catch{return reply(503);}
}
