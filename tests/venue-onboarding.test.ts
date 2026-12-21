import assert from "node:assert/strict";
import { test } from "node:test";
import { emptyOnboardingDraft, parseOnboardingDraft, reviewIssues, duplicateVenueCandidates } from "../src/lib/venue-onboarding.ts";

const id = "00000000-0000-4000-8000-000000000001";
const field = { id, name: "Field 1", sport: "soccer", mapLabel: "" };
const valid = { ...emptyOnboardingDraft, name: "Example Park", address: "100 Example Road", timezone: "America/New_York", fields: [field] };
test("software-only venue is reviewable without equipment or map", () => assert.deepEqual(reviewIssues(parseOnboardingDraft(valid)), []));
test("incomplete draft can be saved but is not review-ready", () => assert.equal(reviewIssues(parseOnboardingDraft(emptyOnboardingDraft)).length, 4));
test("duplicate normalized field names and ids are rejected or flagged", () => {
  assert.throws(() => parseOnboardingDraft({ ...valid, fields: [field, field] }), /Duplicate/);
  const d = parseOnboardingDraft({ ...valid, fields: [field, { ...field, id: "00000000-0000-4000-8000-000000000002", name: " FIELD  1 " }] });
  assert.ok(reviewIssues(d).some(i => i.includes("unique")));
});
test("invalid map URLs and timezones are rejected", () => {
  for (const mapUrl of ["javascript:alert(1)", "http://example.com", "https://username:pw@example.com"]) assert.throws(() => parseOnboardingDraft({ ...valid, mapUrl }));
  assert.throws(() => parseOnboardingDraft({ ...valid, timezone: "Mars/Olympus" }));
});
test("recognizes existing venues by normalized name or address without merging", () => {
  assert.deepEqual(duplicateVenueCandidates(valid, [{ id: "1", name: " EXAMPLE   PARK ", address: null }, { id: "2", name: "Other", address: "100 Example Road" }, { id: "3", name: "Other", address: "200 Example Road" }]).map(v => v.id), ["1", "2"]);
});
test("stable field IDs survive edits; oversized or malformed drafts are denied", () => {
  assert.equal(parseOnboardingDraft({ ...valid, fields: [{ ...field, name: "Pitch A" }] }).fields[0].id, id);
  assert.throws(() => parseOnboardingDraft({ ...valid, fields: [{ ...field, sport: "invalid" }] }));
  assert.throws(() => parseOnboardingDraft({ ...valid, fields: Array(101).fill(field) }));
  assert.throws(() => parseOnboardingDraft({ ...valid, name: "a".repeat(161) }));
});
