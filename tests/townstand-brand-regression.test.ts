import { existsSync, readFileSync } from "node:fs";
import { test } from "node:test";
import assert from "node:assert/strict";

const auditedPaths = [
  "src/app/admin/demo/page.tsx",
  "src/app/admin/ai/page.tsx",
  "src/app/admin/billing/page.tsx",
  "src/app/admin/command-center/page.tsx",
  "src/app/admin/feedback/feedback-form.tsx",
  "src/app/admin/onboarding/page.tsx",
  "src/app/admin/showcase/page.tsx",
  "src/app/demo/venue/page.tsx",
  "src/app/demo/crossroads/staff/page.tsx",
  "src/lib/demo/manhattan-patriots.ts",
  "src/lib/demo/crossroads-presentation.ts",
  "src/lib/demo/crossroads-gm.ts",
  "src/lib/demo/crossroads-digital-experience.ts",
  "src/lib/media-engine.ts",
  "src/lib/public-error.ts",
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
   assert.doesNotMatch(source, /GameDay (?:OS|Team|Venue|Family|Live|Tournament|Media Engine|AI|Identity|Command Center)\b/, path);
 }
});


test("full Venue demo launchpad links to existing product routes and labels the fictional boundary", () => {
  const source = readFileSync("src/app/demo/venue/page.tsx", "utf8");
  const routes = [
    "/demo/crossroads/today",
    "/venue/crossroads/tournament",
    "/demo/crossroads/operations",
    "/demo/crossroads/staff",
    "/demo/crossroads/tv",
    "/demo/crossroads/media",
    "/venue/crossroads/family",
    "/demo/crossroads/gm",
    "/demo/crossroads/presentation",
    "/demo/nlsa/today",
    "/login",
  ];
  for (const route of routes) {
    assert.ok(source.includes(route), route);
    assert.ok(existsSync("src/app" + route + "/page.tsx"), route);
  }
  assert.match(source, /Fictional demonstration data/);
  assert.match(source, /No real schedule, alerts, devices, hardware or integrations are connected/);
  assert.match(source, /existing authenticated role and venue permissions/);
});

test("printed QR branding changes do not change destination helpers or scope checks", () => {
  for (const [path, destination] of [
    ["src/app/admin/fields/[fieldId]/qr/page.tsx", "getPublicFieldUrl"],
    ["src/app/admin/venues/[venueId]/qr/page.tsx", "getPublicVenueUrl"],
  ]) {
    const source = readFileSync(path, "utf8");
    assert.match(source, /\bTS\b/);
    assert.doesNotMatch(source, /\bGD\b/);
    assert.ok(source.includes(destination));
    assert.match(source, /venueInScope/);
    assert.match(source, /publicAppUrlPointsToLocalhost/);
  }
});
