"use server";
import { revalidatePath } from "next/cache";
import { startGateway,revokeGateway,approveGatewayDiscovery } from "@/lib/services/onboarding-gateway";
const path="/admin/venues/onboarding/gateway";
export type EnrollmentResult={error?:string;gatewayId?:string;claimCode?:string};
export async function startGatewayAction(_previous:EnrollmentResult,form:FormData):Promise<EnrollmentResult>{
 try{
  const result=await startGateway({org:String(form.get("org")??""),venueId:String(form.get("venueId")??""),fieldId:String(form.get("fieldId")??""),confirmed:form.get("confirm")==="yes"});
  revalidatePath(path);
  return result;
 }catch{return {error:"Could not enroll. Confirm permissions, publication and whether this field already has a pending or paired gateway."};}
}
export async function revokeGatewayAction(_previous:{error?:string;saved?:boolean},form:FormData){
 try{
  if(form.get("confirm")!=="yes")throw new Error("Confirm revocation.");
  await revokeGateway(String(form.get("org")??""),String(form.get("venueId")??""),String(form.get("gatewayId")??""));
  revalidatePath(path);
  return {saved:true};
 }catch{return {error:"Could not revoke gateway. Check permissions and scope."};}
}

export async function approveDiscoveryAction(_previous:{error?:string;saved?:boolean},form:FormData){
 try{
  await approveGatewayDiscovery({org:String(form.get("org")??""),venueId:String(form.get("venueId")??""),gatewayId:String(form.get("gatewayId")??""),assetId:String(form.get("assetId")??""),confirmed:form.get("confirm")==="yes"});
  revalidatePath(path);
  return {saved:true};
 }catch{return {error:"Discovery unavailable. Check scope, gateway pairing and existing approvals."};}
}
