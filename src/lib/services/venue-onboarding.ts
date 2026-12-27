import { assertControlledPilotEnvironment,assertControlledPilotActor } from "../controlled-pilot";
import { getSessionContext } from "@/lib/access/session";
import { hasPermission, isPlatformAdmin } from "@/lib/access/capabilities";
import { getCurrentOrganizationScope } from "@/lib/organization-scope";
import { getSupabaseAdminClient } from "@/lib/supabase/server";
import { requirePermission } from "./identity";
import { duplicateVenueCandidates, emptyOnboardingDraft, parseOnboardingDraft, type OnboardingDraft } from "../venue-onboarding";
import type { Json } from "@/lib/supabase/types";

export async function authorizeVenueOnboarding() {
  assertControlledPilotEnvironment();
  const ctx = await getSessionContext();
  if (!ctx || !ctx.userId || ctx.isImpersonating || !hasPermission(ctx, "venue.manage")) throw new Error("Venue onboarding is not available for this session.");
  const organizationId = ctx.scopeType === "organization" ? ctx.scopeId : isPlatformAdmin(ctx) ? await getCurrentOrganizationScope() : null;
  if (!organizationId) throw new Error("Select an organization before starting venue onboarding.");
  assertControlledPilotActor({organizationId,actorId:ctx.userId,scopeType:ctx.scopeType,isImpersonating:ctx.isImpersonating});
  await requirePermission(ctx.userId, "venue.manage", "organization", organizationId);
  return { organizationId, actorId: ctx.userId };
}

export type DraftSnapshot = { draft: OnboardingDraft; revision: number; organizationId: string; duplicates: { id: string; name: string }[] };

async function candidates(organizationId: string, draft: OnboardingDraft) {
  if (!draft.name && !draft.address) return [];
  const { data, error } = await getSupabaseAdminClient().from("venues").select("id,name,address").eq("organization_id", organizationId);
  if (error) throw new Error("Could not check for duplicate venues.");
  return duplicateVenueCandidates(draft, data ?? []);
}

export async function loadVenueOnboarding(): Promise<DraftSnapshot> {
  const { organizationId, actorId } = await authorizeVenueOnboarding();
  const { data, error } = await getSupabaseAdminClient().from("venue_onboarding_drafts").select("payload,revision").eq("organization_id", organizationId).eq("actor_user_id", actorId).maybeSingle();
  if (error) throw new Error("Unable to load the onboarding draft.");
  const draft = data ? parseOnboardingDraft(data.payload) : emptyOnboardingDraft;
  return { draft, revision: data?.revision ?? 0, organizationId, duplicates: await candidates(organizationId, draft) };
}

export async function saveVenueOnboarding(input: unknown, expectedRevision: number, expectedOrganizationId: string): Promise<DraftSnapshot> {
  const { organizationId, actorId } = await authorizeVenueOnboarding();
  if (organizationId !== expectedOrganizationId) throw new Error("Organization changed. Reload before saving.");
  if (!Number.isSafeInteger(expectedRevision) || expectedRevision < 0 || expectedRevision >= 2147483646) throw new Error("Invalid draft revision.");
  const draft = parseOnboardingDraft(input);
  const duplicates = await candidates(organizationId, draft);
  const db = getSupabaseAdminClient();
  const payload = draft as unknown as Json;
  const result = expectedRevision === 0
    ? await db.from("venue_onboarding_drafts").insert({ organization_id: organizationId, actor_user_id: actorId, payload }).select("revision").single()
    : await db.from("venue_onboarding_drafts").update({ payload, revision: expectedRevision + 1, updated_at: new Date().toISOString() }).eq("organization_id", organizationId).eq("actor_user_id", actorId).eq("revision", expectedRevision).select("revision").maybeSingle();
  if (result.error || !result.data) throw new Error("Draft could not be saved. Reload if it was changed in another tab.");
  return { draft, revision: result.data.revision, organizationId, duplicates };
}
