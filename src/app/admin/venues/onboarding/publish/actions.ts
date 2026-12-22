"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { publishVenue,setPublicationVisibility } from "@/lib/services/onboarding-publication";
const route="/admin/venues/onboarding/publish";
export async function publishAction(form:FormData){
 try{await publishVenue({org:String(form.get("org")??""),draftRevision:Number(form.get("draftRevision")),inventoryRevision:Number(form.get("inventoryRevision")),planRevision:Number(form.get("planRevision")),confirm:form.get("confirm")==="yes"});}
 catch{redirect(route+"?error=1");}
 revalidatePath("/admin/venues");revalidatePath("/admin/fields");redirect(route+"?saved=1");
}
export async function visibilityAction(form:FormData){
 try{const enabled=form.get("visibility");if(enabled!=="show"&&enabled!=="hide")throw new Error("Invalid choice.");await setPublicationVisibility(String(form.get("org")??""),String(form.get("venueId")??""),enabled==="show");}
 catch{redirect(route+"?error=1");}
 redirect(route+"?saved=1");
}
