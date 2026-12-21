import { readFileSync } from "node:fs";
import { test } from "node:test";
import assert from "node:assert/strict";

const auditedPaths = [
  "src/app/admin/demo/page.tsx",
  "src/app/admin/scoreboards/scoreboard-form.tsx",
  "src/app/demo/crossroads/today/page.tsx",
  "src/app/demo/crossroads/tv/page.tsx",
  "src/app/dev-login/page.tsx",
  "src/app/scoreboard/scoreboard-display.tsx",
  "src/app/display/venue/venue-display-board.tsx",
  "src/components/assets/asset-register.tsx",
  "src/app/admin/automations/marketplace/page.tsx",
  "src/app/admin/fields/[fieldId]/qr/page.tsx",
  "src/app/admin/command-center/end-of-day/page.tsx",
  "src/app/admin/fields/[fieldId]/control/page.tsx",
  "src/app/admin/feedback/page.tsx",
  "src/app/admin/identity/roles/page.tsx",
  "src/app/admin/identity/teams/page.tsx",
  "src/app/admin/integrations/daktronics/page.tsx",
  "src/app/admin/impact/page.tsx",
  "src/app/admin/integrations/calendar-import-adapter.tsx",
  "src/app/admin/import/import-wizard.tsx",
  "src/app/admin/integrations/sportsengine/page.tsx",
  "src/app/admin/organizations/page.tsx",
  "src/app/admin/operations-center/page.tsx",
  "src/app/admin/roles/page.tsx",
  "src/app/admin/sessions/[sessionId]/command-center/page.tsx",
  "src/app/admin/schema-audit/page.tsx",
  "src/app/admin/sessions/generate/generator-tool.tsx",
  "src/app/admin/sessions/generate/page.tsx",
  "src/app/admin/sessions/import/import-tool.tsx",
  "src/app/admin/sponsors/report/page.tsx",
  "src/app/admin/sync/review/page.tsx",
  "src/app/admin/system-health/page.tsx",
  "src/app/admin/venues/[venueId]/qr/page.tsx",
  "src/app/officiate/[token]/page.tsx",
  "src/app/venue/crossroads/maintenance/new/page.tsx",
  "src/app/venue/crossroads/operations/page.tsx",
  "src/app/score/[token]/score-pad.tsx",
  "src/app/venue/crossroads/page.tsx",
  "src/components/ai/ai-recommendations-panel.tsx",
  "src/components/crossroads/media-engine-panels.tsx",
  "src/components/patriots/patriots-demo.tsx",
  "src/components/maintenance/maintenance-request-center.tsx",
  "src/components/demo/presentation-mode.tsx",
  "src/components/field-qr-code.tsx"
];
test("Townstand audited UI surfaces have no retired product labels", () => {
 for (const path of auditedPaths) {
   const source = readFileSync(path, "utf8").replaceAll('"GameDay Team QA"', '"legacy fixture source label"');
   assert.doesNotMatch(source, /GameDay (?:OS|Team|Venue|Family|Live|Tournament)\\b/, path);
 }
});
