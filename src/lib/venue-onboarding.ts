import { isValidTimeZone } from "./venue-timezone.ts";

export type OnboardingField = { id: string; name: string; sport: string; mapLabel: string };
export type OnboardingDraft = { name: string; address: string; description: string; timezone: string; mapUrl: string; mapNotes: string; fields: OnboardingField[] };
export const emptyOnboardingDraft: OnboardingDraft = { name: "", address: "", description: "", timezone: "", mapUrl: "", mapNotes: "", fields: [] };
export const onboardingSports = ["baseball", "softball", "soccer", "football", "lacrosse", "basketball", "volleyball", "hockey", "tennis", "pickleball", "track", "other"] as const;

const plain = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const string = (value: unknown, limit: number) => {
  if (typeof value !== "string" || value.length > limit) throw new Error("Invalid or oversized draft entry.");
  return value.trim();
};
export const normalizeName = (value: string) => value.trim().replace(/\s+/g, " ").toLowerCase();

export function parseOnboardingDraft(value: unknown): OnboardingDraft {
  if (!plain(value) || !Array.isArray(value.fields) || value.fields.length > 100) throw new Error("A draft may contain up to 100 fields.");
  const fields = value.fields.map((field: unknown) => {
    if (!plain(field)) throw new Error("Invalid field.");
    const id = string(field.id, 36);
    const sport = string(field.sport, 30);
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id) || !onboardingSports.some((s) => s === sport)) throw new Error("Invalid field identifier or sport.");
    return { id, sport, name: string(field.name, 120), mapLabel: string(field.mapLabel, 80) };
  });
  if (new Set(fields.map((f) => f.id)).size !== fields.length) throw new Error("Duplicate field identifier.");
  const timezone = string(value.timezone, 100);
  if (timezone && !isValidTimeZone(timezone)) throw new Error("Choose a valid venue timezone.");
  const mapUrl = string(value.mapUrl, 2048);
  if (mapUrl) {
    let url: URL;
    try { url = new URL(mapUrl); } catch { throw new Error("Enter a valid HTTPS map link."); }
    if (url.protocol !== "https:" || url.username || url.password) throw new Error("Enter a valid HTTPS map link.");
  }
  return { name: string(value.name, 160), address: string(value.address, 300), description: string(value.description, 1000), timezone, mapUrl, mapNotes: string(value.mapNotes, 2000), fields };
}

export function reviewIssues(draft: OnboardingDraft): string[] {
  const issues: string[] = [];
  if (!draft.name.trim()) issues.push("Enter a venue name.");
  if (!draft.address.trim()) issues.push("Enter the venue address.");
  if (!draft.timezone || !isValidTimeZone(draft.timezone)) issues.push("Choose the venue timezone.");
  if (!draft.fields.length) issues.push("Add at least one playing field or court.");
  if (draft.fields.some((f) => !f.name.trim())) issues.push("Name every field.");
  const names = draft.fields.map((f) => normalizeName(f.name)).filter(Boolean);
  if (new Set(names).size !== names.length) issues.push("Field names must be unique within the venue.");
  return issues;
}

export function duplicateVenueCandidates(draft: OnboardingDraft, venues: { id: string; name: string; address: string | null }[]): { id: string; name: string }[] {
  const name = normalizeName(draft.name);
  const address = normalizeName(draft.address);
  return venues.filter((v) => (name && normalizeName(v.name) === name) || (address && normalizeName(v.address ?? "") === address)).map(({ id, name }) => ({ id, name }));
}
