"use server";

import { saveVenueOnboarding } from "@/lib/services/venue-onboarding";

export async function saveOnboardingAction(input: unknown, revision: number, organizationId: string) {
  try {
    return { snapshot: await saveVenueOnboarding(input, revision, organizationId) };
  } catch {
    return { error: "Unable to save. Confirm your organization, draft revision, and permissions, then try again." };
  }
}
