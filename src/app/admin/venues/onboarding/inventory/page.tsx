import Link from "next/link";
import { loadInventory } from "@/lib/services/onboarding-inventory";
import { InventoryForm } from "./inventory-form";
export const dynamic="force-dynamic";
export default async function InventoryPage(){
 const snapshot=await loadInventory().catch(()=>null);
 return <section className="mx-auto max-w-5xl px-4 py-8">
 <Link href="/admin/venues/onboarding/equipment" className="text-sm font-bold underline">Back to equipment walkthrough</Link>
 <h1 className="mt-4 text-3xl font-bold">Infrastructure inventory</h1>
 <p className="mt-2 text-[var(--muted)]">Assign physical equipment to fields or shared zones. No device control is enabled.</p>
 {snapshot?<><InventoryForm initial={snapshot}/>{snapshot.revision>0&&<Link href="/admin/venues/onboarding/compatibility" className="mt-6 inline-block font-bold underline">Review integration compatibility</Link>}</>:<p role="alert" className="mt-6">Save an authorized venue draft first. Inventory may require the isolated staging migration.</p>}
 </section>;
}
