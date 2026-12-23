import { SPONSOR_ASSET_CATALOG, PACKAGE_TEMPLATES } from "../services/sponsor-fulfillment-core.ts";
import { effectiveProhibitedCategories, filterProhibitedPlacements } from "../services/sponsor-policy-core.ts";
import type { SponsorCategoryKey } from "../services/sponsor-category-core.ts";

type DemoFieldSponsor = {
  fieldId: string | null;
  sponsor: { name: string; category: SponsorCategoryKey };
};
// Synthetic creative labels only: no actual sponsor organization or endorsement.
const placements: DemoFieldSponsor[] = [
  { fieldId: "jp-field-2", sponsor: { name: "Sample Sporting Goods Partner", category: "youth_sports_retail" } },
  { fieldId: "jp-field-4", sponsor: { name: "Sample Community Bank", category: "bank_financial" } },
  { fieldId: "jp-field-5", sponsor: { name: "Sample Recreation Partner", category: "retail" } },
  { fieldId: "jp-field-6", sponsor: { name: "Sample Recreation Partner", category: "retail" } },
  { fieldId: null, sponsor: { name: "Sample Tournament Partner", category: "retail" } },
];

export function jpSponsorForField(fieldId: string, prohibited: readonly SponsorCategoryKey[] = effectiveProhibitedCategories(undefined).categories): string | null {
  // Reuse the product's normal public sponsor policy filter. Field inventory
  // wins over the venue-wide fallback; unknown/non-demo fields are denied.
  if (!/^jp-field-[1-6]$/.test(fieldId)) return null;
  const { visible } = filterProhibitedPlacements(placements, prohibited);
  return visible.find(p => p.fieldId === fieldId)?.sponsor.name ??
    visible.find(p => p.fieldId === null)?.sponsor.name ?? null;
}

export const jpSponsorInventoryExamples = [
  { label: "Family field lookup and schedule", detail: "Field sponsor follows the published assignment; a venue-wide partner can fill unsold field inventory." },
  { label: SPONSOR_ASSET_CATALOG.field_signage.label, detail: "Field signs and directions, with sponsorship subordinate to essential game information." },
  { label: SPONSOR_ASSET_CATALOG.scoreboard_logo.label, detail: "Existing championship video boards could carry approved creative if the controller supports it." },
  { label: SPONSOR_ASSET_CATALOG.livestream_bumper.label, detail: "Future permitted game feed and restaurant-screen placement; commercial rights required." },
] as const;
export const jpPackageNames = PACKAGE_TEMPLATES.map(p => p.name);
