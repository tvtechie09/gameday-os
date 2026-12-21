import Link from "next/link";
import { loadVenueOnboarding } from "@/lib/services/venue-onboarding";
import { listEvidence } from "@/lib/services/onboarding-evidence";
import { EquipmentForm } from "./equipment-form";
export const dynamic = "force-dynamic";
export default async function EquipmentPage() {
  const result = await Promise.all([loadVenueOnboarding(), listEvidence()]).catch(() => null);
  return <section className="mx-auto max-w-3xl px-4 py-8">
    <Link href="/admin/venues/onboarding" className="text-sm font-bold underline">Back to venue draft</Link>
    <h1 className="mt-4 text-3xl font-bold">Equipment walkthrough</h1>
    {result && result[0].revision>0 && <Link href="/admin/venues/onboarding/inventory" className="mt-4 inline-flex rounded-lg border px-4 py-3 font-semibold">Continue to infrastructure inventory</Link>}
    {result && result[0].revision > 0 ? <EquipmentForm key={result[0].organizationId} org={result[0].organizationId} fields={result[0].draft.fields} initial={result[1].records} ai={result[1].recognitionAvailable} /> : <p role="alert" className="mt-4">Save an authorized venue draft first. Equipment evidence may not be available until the staging migration is installed.</p>}
  </section>;
}
