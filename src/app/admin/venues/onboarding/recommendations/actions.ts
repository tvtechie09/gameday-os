"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { saveAutomationPlan } from "@/lib/services/onboarding-automation-plan";
const path="/admin/venues/onboarding/recommendations";
function meta(form:FormData){
 return {org:String(form.get("org")??""),revision:Number(form.get("revision")),inventoryRevision:Number(form.get("inventoryRevision")),parentRevision:Number(form.get("parentRevision"))};
}
export async function savePolicies(form:FormData){
 try{
  const ids=form.getAll("fieldId");
  if(ids.length>100||ids.some(id=>typeof id!=="string"))throw new Error("Invalid fields.");
  const policies=ids.map(id=>({fieldId:id,environment:form.get("environment:"+id),trainer:form.get("trainer:"+id),windowStart:form.get("start:"+id)??"",windowEnd:form.get("end:"+id)??"",bufferMinutes:Number(form.get("buffer:"+id)??0)}));
  await saveAutomationPlan({...meta(form),change:{type:"policies",policies}});
 }catch{redirect(path+"?error=1");}
 revalidatePath(path);redirect(path+"?saved=1");
}
export async function reviewRecommendation(form:FormData){
 try{
  const decision=form.get("decision");
  if(decision!=="approve"&&decision!=="withdraw")throw new Error("Invalid decision.");
  await saveAutomationPlan({...meta(form),change:{type:"decision",key:String(form.get("key")??""),approve:decision==="approve"}});
 }catch{redirect(path+"?error=1");}
 revalidatePath(path);redirect(path+"?saved=1");
}
