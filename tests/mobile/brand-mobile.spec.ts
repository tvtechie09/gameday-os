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
