"use server";
import { saveInventory } from "@/lib/services/onboarding-inventory";
export async function saveInventoryAction(input:unknown,revision:number,parentRevision:number,org:string){
 try{return await saveInventory(input,revision,parentRevision,org);}catch{return {error:"Unable to save. Reload and verify draft permissions and revision."};}
}
