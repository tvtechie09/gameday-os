import { test, expect } from "@playwright/test";

for (const path of ["/login", "/", "/demo/venue", "/demo/crossroads/today", "/demo/crossroads/presentation", "/demo/manhattan-patriots/gameday"]) {
  test(`public ${path} branding and mobile width`, async ({ page }) => {
    const response = await page.goto(path);
    expect(response?.ok()).toBeTruthy();
    await expect(page).toHaveTitle(path === "/demo/manhattan-patriots/gameday"
      ? "Manhattan Patriots · Townstand Concept"
      : /Townstand Venue/);
    await expect(page.locator("body")).toContainText("Townstand");
    await expect(page.locator("body")).not.toContainText(/GameDay OS|Nurve Sports Operations|GameDay coordinates|GameDay Media Engine/);
    const width = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, viewport: document.documentElement.clientWidth }));
    expect(width.scroll).toBeLessThanOrEqual(width.viewport + 1);
  });
}

test("Venue launchpad opens the existing guided operations tour and changes the fictional scenario", async ({ page }) => {
  await page.goto("/demo/venue");
  await expect(page.getByRole("note")).toContainText("Fictional demonstration data");
  await page.getByRole("link", { name: "Start the guided tour" }).click();
  await expect(page).toHaveURL(/\/demo\/crossroads\/presentation/);
  await page.getByTestId("presentation-next").click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText(/tournament director/i);
  await page.getByTestId("presentation-scenario-weather_delay").click();
  await expect(page.getByText("Active scenario", { exact: true }).locator("..")).toContainText("Weather Delay");
  await page.getByTestId("presentation-restart").click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText(/staff arrives/i);
});

test("fictional parent role does not see staff work items", async ({ page }) => {
  await page.goto("/demo/crossroads/staff?role=parent");
  await expect(page.getByText("Staff Mode is hidden from parent/family roles")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Assigned Maintenance Requests" })).toHaveCount(0);
});


test("JP Sports native Venue preview uses approved field changes across roles", async ({ page }) => {
  const response = await page.goto("/demo/jp-sports");
  expect(response?.ok()).toBeTruthy();
  await expect(page).toHaveTitle("JP Sports · Townstand Venue Preview");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("connected tournament-day");
  await expect(page.getByRole("button", { name: "Approve and publish to demo views" })).toBeDisabled();
  await page.getByRole("button", { name: "Simulate field change to Field 4" }).click();
  await page.getByRole("button", { name: "Family", exact: true }).click();
  await expect(page.getByTestId("jp-published-assignment")).toHaveText("Field 2 · 9:30 AM");
  await expect(page.getByTestId("jp-published-sponsor")).toContainText("Sample Sporting Goods Partner");
  await page.getByRole("button", { name: "Command Center" }).click();
  await page.getByRole("checkbox", { name: "Confirm sample destination availability and official organizer approval" }).check();
  await page.getByRole("button", { name: "Approve and publish to demo views" }).click();
  for (const role of ["Family", "Coach", "Gate & field"] as const) {
    await page.getByRole("button", { name: role, exact: true }).click();
    await expect(page.getByTestId("jp-published-assignment")).toHaveText("Field 4 · 9:30 AM");
    await expect(page.getByTestId("jp-published-sponsor")).toContainText("Sample Community Bank");
  }
  await expect(page.getByText(/Field 2 sign: Game moved/)).toBeVisible();
  await page.getByRole("button", { name: "Venue display" }).click();
  await expect(page.getByText("Field 4", { exact: true })).toBeVisible();
  await expect(page.getByText("Field 3", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Staff & equipment" }).click();
  await expect(page.getByRole("heading", { name: "Field readiness checklist" })).toBeVisible();
  await page.getByRole("button", { name: "Tournament", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Venue field board · actual command center logic" })).toBeVisible();
  await page.getByRole("button", { name: "Sponsorship" }).click();
  await expect(page.getByRole("heading", { name: "Plate’D Social · future on-site TV concept" })).toBeVisible();
  await expect(page.getByTestId("jp-tv-sponsor")).toContainText("Sample Recreation Partner");
  await expect(page.getByText(/A consumer access pass is not a public-display license/)).toBeVisible();
  await expect(page.getByText(/no video playing/)).toBeVisible();
  const sponsorWidth=await page.evaluate(()=>({scroll:document.documentElement.scrollWidth,viewport:document.documentElement.clientWidth}));
  expect(sponsorWidth.scroll).toBeLessThanOrEqual(sponsorWidth.viewport+1);
  await page.getByRole("button", { name: "Reset demo" }).click();
  await expect(page.getByRole("button", { name: "Simulate field change to Field 4" })).toBeEnabled();
  const width=await page.evaluate(()=>({scroll:document.documentElement.scrollWidth,viewport:document.documentElement.clientWidth}));
  expect(width.scroll).toBeLessThanOrEqual(width.viewport+1);
});
