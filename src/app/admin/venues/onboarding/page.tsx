import Link from "next/link";
import { loadVenueOnboarding } from "@/lib/services/venue-onboarding";
import { OnboardingForm } from "./onboarding-form";

export const dynamic = "force-dynamic";

export default async function VenueOnboardingPage() {
  const initial = await loadVenueOnboarding().catch(() => null);
  return (
    <section className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
      <Link href="/admin/venues" className="text-sm font-bold underline">Back to venues</Link>
      <h1 className="mt-4 text-3xl font-bold">Set up a venue</h1>
      <p className="mt-2 text-[var(--muted)]">Create a private review draft. No hardware or integrations are required.</p>
      {initial ? <><OnboardingForm initial={initial} />{initial.revision>0&&<Link href="/admin/venues/onboarding/publish" className="mt-6 inline-block font-bold underline">Review and publish venue</Link>}</> : <p role="alert" className="mt-6 rounded-lg border p-4">Onboarding is unavailable. Select an authorized organization and reload, or contact your administrator.</p>}
    </section>
  );
}
