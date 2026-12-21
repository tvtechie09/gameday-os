import Link from "next/link";
import { VenueForm } from "./venue-form";

export default function NewVenuePage() {
  return (
    <section className="mx-auto max-w-4xl px-4 py-8 sm:px-6 lg:px-8">
      <div>
        <p className="text-sm font-bold uppercase tracking-[0.18em] text-[var(--accent-strong)]">Venue setup</p>
        <h1 className="mt-2 text-3xl font-black sm:text-4xl">Create a venue</h1>
        <p className="mt-3 max-w-2xl text-base leading-7 text-[var(--muted)]">
          Create a venue directly, or use guided onboarding to prepare a private review draft.
        </p>
      </div>

      <Link href="/admin/venues/onboarding" className="mt-5 inline-flex min-h-11 items-center rounded-lg border px-4 font-bold">Start guided onboarding</Link>
      <VenueForm />
    </section>
  );
}
