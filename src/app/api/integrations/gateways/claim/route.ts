import { controlledPilotEnabled } from "@/lib/controlled-pilot";
import { NextResponse } from "next/server";
import { getSupabaseAdminClient } from "@/lib/supabase/server";
import { hashGatewayToken,parseGatewayClaim,readBearer,readGatewayJson } from "@/lib/gateway-enrollment";
export const dynamic="force-dynamic";
export const runtime="nodejs";
function reply(status:number){return NextResponse.json({ok:status===200},{status,headers:{"Cache-Control":"no-store"}});}
export async function POST(request:Request){
 if(controlledPilotEnabled())return reply(403);
 const bearer=readBearer(request.headers.get("authorization"));
 if(!bearer)return reply(401);
 let input:ReturnType<typeof parseGatewayClaim>;
 try{input=parseGatewayClaim(await readGatewayJson(request));}catch{return reply(400);}
 try{
  const {data,error}=await getSupabaseAdminClient().rpc("claim_venue_gateway",{p_gateway:input.gatewayId,p_claim_hash:hashGatewayToken(bearer),p_token_hash:input.deviceTokenHash});
  if(error)return reply(503);
  return reply(data?200:401);
 }catch{return reply(503);}
}
