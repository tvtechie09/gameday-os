import { createHash } from "node:crypto";
import { getSupabaseAdminClient } from "@/lib/supabase/server";
import { authorizeVenueOnboarding, loadVenueOnboarding } from "./venue-onboarding";
import { MAX_PHOTO_BYTES, sanitizeEvidenceJpeg, parseReview, parseFindings, type EquipmentFinding, type ReviewedFinding } from "../equipment-evidence";
import { safelyLogAudit } from "./identity";
import { recognizeEquipment, visionEnabled } from "./equipment-vision";
import type { Json } from "@/lib/supabase/types";

const columns = "id,field_id,findings,review,recognition_state,revision,created_at,expires_at" as const;
export type Evidence = { id: string; fieldId: string | null; findings: EquipmentFinding[]; review: ReviewedFinding[]; state: string; revision: number; createdAt: string; expiresAt: string };
function mapped(row: { id: string; field_id: string | null; findings: Json; review: Json; recognition_state: string; revision: number; created_at: string; expires_at: string }): Evidence {
  return { id: row.id, fieldId: row.field_id, findings: parseFindings(row.findings), review: parseReview(row.review), state: row.recognition_state, revision: row.revision, createdAt: row.created_at, expiresAt: row.expires_at };
}
async function scoped(expectedOrg?: string) {
  const scope = await authorizeVenueOnboarding();
  if (expectedOrg !== undefined && scope.organizationId !== expectedOrg) throw new Error("Organization changed.");
  return { ...scope, db: getSupabaseAdminClient() };
}
function validId(id: string) { if (!/^[0-9a-f-]{36}$/i.test(id)) throw new Error("Invalid evidence ID."); }
export async function listEvidence() {
  const { db, organizationId, actorId } = await scoped();
  const { data, error } = await db.from("venue_onboarding_evidence").select(columns).eq("organization_id", organizationId).eq("actor_user_id", actorId).order("created_at", { ascending: false });
  if (error) throw new Error("Evidence unavailable.");
  return { records: (data ?? []).map(mapped), recognitionAvailable: visionEnabled() };
}
export async function captureEvidence(form: FormData, expectedOrg: string) {
  const { db, organizationId, actorId } = await scoped(expectedOrg);
  const snapshot = await loadVenueOnboarding();
  if (snapshot.organizationId !== organizationId || !snapshot.revision) throw new Error("Save the venue draft first.");
  if (form.get("equipmentOnly") !== "yes") throw new Error("Confirm the photo contains only authorized equipment.");
  const fieldId = String(form.get("fieldId") ?? "") || null;
  if (fieldId && !snapshot.draft.fields.some(f => f.id === fieldId)) throw new Error("Select a field from your saved draft.");
  const file = form.get("photo");
  if (!(file instanceof File) || file.type !== "image/jpeg" || file.size > MAX_PHOTO_BYTES) throw new Error("Use a compressed equipment JPEG.");
  const bytes = sanitizeEvidenceJpeg(new Uint8Array(await file.arrayBuffer()));
  const fingerprint = createHash("sha256").update(bytes).digest("hex");
  const jpeg = Buffer.from(bytes).toString("base64");
  const existing = await db.from("venue_onboarding_evidence").select(columns).eq("organization_id", organizationId).eq("actor_user_id", actorId).eq("fingerprint", fingerprint).maybeSingle();
  if (existing.error) throw new Error("Could not check for repeated photo.");
  if (existing.data) return { record: mapped(existing.data), duplicate: true };
  const { data, error } = await db.from("venue_onboarding_evidence").insert({ organization_id: organizationId, actor_user_id: actorId, field_id: fieldId, fingerprint, jpeg_base64: jpeg }).select(columns).single();
  if (error || !data) throw new Error("Photo not saved. Retry; the photo limit is 30 per draft.");
  await safelyLogAudit({ action: "venue.onboarding.evidence.created", actorUserId: actorId, resourceType: "venue_onboarding_evidence", resourceId: data.id, scopeType: "organization", scopeId: organizationId });
  return { record: mapped(data), duplicate: false };
}
export async function readEvidencePhoto(id: string, expectedOrg: string) {
  validId(id);
  const { db, organizationId, actorId } = await scoped(expectedOrg);
  const { data, error } = await db.from("venue_onboarding_evidence").select("jpeg_base64,expires_at").eq("id", id).eq("organization_id", organizationId).eq("actor_user_id", actorId).maybeSingle();
  if (error || !data || Date.parse(data.expires_at) <= Date.now()) throw new Error("Photo unavailable or expired.");
  return "data:image/jpeg;base64," + data.jpeg_base64;
}
export async function requestRecognition(id: string, revision: number, expectedOrg: string, confirmed: boolean) {
  validId(id);
  if (!confirmed || !visionEnabled()) throw new Error("Recognition is not approved or configured.");
  const { db, organizationId, actorId } = await scoped(expectedOrg);
  // Claim a single attempt atomically; no repeat provider calls on double clicks.
  const { data, error } = await db.from("venue_onboarding_evidence").update({ recognition_state: "processing", revision: revision + 1 }).eq("id", id).eq("organization_id", organizationId).eq("actor_user_id", actorId).eq("revision", revision).in("recognition_state", ["not_requested", "failed"]).gt("expires_at", new Date().toISOString()).select("jpeg_base64").maybeSingle();
  if (error || !data) throw new Error("Evidence changed or recognition is unavailable.");
  let findings: EquipmentFinding[] = [];
  let state = "failed";
  try { findings = await recognizeEquipment(data.jpeg_base64); state = "suggested"; } catch { /* No provider secrets, raw errors, or image payloads in logs. */ }
  const refreshed = await scoped(expectedOrg);
  if (refreshed.actorId !== actorId) throw new Error("Session changed.");
  const result = await refreshed.db.from("venue_onboarding_evidence").update({ findings: findings as unknown as Json, recognition_state: state, revision: revision + 2 }).eq("id", id).eq("organization_id", organizationId).eq("actor_user_id", actorId).eq("revision", revision + 1).eq("recognition_state", "processing").select(columns).maybeSingle();
  if (result.error || !result.data) throw new Error("Recognition could not be saved.");
  await safelyLogAudit({ action: "venue.onboarding.evidence.recognition", actorUserId: actorId, resourceType: "venue_onboarding_evidence", resourceId: id, scopeType: "organization", scopeId: organizationId, metadata: { state } });
  return mapped(result.data);
}
export async function reviewEvidence(id: string, revision: number, input: unknown, expectedOrg: string) {
  validId(id);
  const review = parseReview(input);
  const { db, organizationId, actorId } = await scoped(expectedOrg);
  const result = await db.from("venue_onboarding_evidence").update({ review: review as unknown as Json, revision: revision + 1 }).eq("id", id).eq("organization_id", organizationId).eq("actor_user_id", actorId).eq("revision", revision).neq("recognition_state", "processing").gt("expires_at", new Date().toISOString()).select(columns).maybeSingle();
  if (result.error || !result.data) throw new Error("Evidence changed. Reload before reviewing.");
  await safelyLogAudit({ action: "venue.onboarding.evidence.reviewed", actorUserId: actorId, resourceType: "venue_onboarding_evidence", resourceId: id, scopeType: "organization", scopeId: organizationId });
  return mapped(result.data);
}
export async function deleteEvidence(id: string, expectedOrg: string) {
  validId(id);
  const { db, organizationId, actorId } = await scoped(expectedOrg);
  const { data, error } = await db.from("venue_onboarding_evidence").delete().eq("id", id).eq("organization_id", organizationId).eq("actor_user_id", actorId).select("id").maybeSingle();
  if (error) throw new Error("Unable to delete evidence.");
  if (data) await safelyLogAudit({ action: "venue.onboarding.evidence.deleted", actorUserId: actorId, resourceType: "venue_onboarding_evidence", resourceId: id, scopeType: "organization", scopeId: organizationId });
}
