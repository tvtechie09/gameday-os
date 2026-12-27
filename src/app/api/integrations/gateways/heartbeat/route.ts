import { controlledPilotEnabled } from "@/lib/controlled-pilot";
import { NextResponse } from "next/server";
import { getSupabaseAdminClient } from "@/lib/supabase/server";
import { hashGatewayToken,parseGatewayHeartbeat,readBearer,readGatewayJson } from "@/lib/gateway-enrollment";
export const dynamic="force-dynamic";
export const runtime="nodejs";
function reply(status:number){return NextResponse.json({ok:status===200},{status,headers:{"Cache-Control":"no-store"}});}
export async function POST(request:Request){
 if(controlledPilotEnabled())return reply(403);
 const bearer=readBearer(request.headers.get("authorization"));
 if(!bearer)return reply(401);
 let input:ReturnType<typeof parseGatewayHeartbeat>;
 try{input=parseGatewayHeartbeat(await readGatewayJson(request));}catch{return reply(400);}
 try{
  const {data,error}=await getSupabaseAdminClient().rpc("heartbeat_venue_gateway",{p_gateway:input.gatewayId,p_token_hash:hashGatewayToken(bearer),p_transport:input.transport,p_version:input.version,p_uptime:input.uptimeSeconds});
  if(error)return reply(503);
  return reply(data?200:401);
 }catch{return reply(503);}
}
