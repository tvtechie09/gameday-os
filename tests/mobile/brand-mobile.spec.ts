import { test, expect } from "@playwright/test";

for (const path of ["/login", "/"]) {
  test(`public ${path} branding and mobile width`, async ({ page }) => {
    const response = await page.goto(path);
    expect(response?.ok()).toBeTruthy();
    await expect(page).toHaveTitle(/Townstand Venue/);
    await expect(page.locator("body")).toContainText("Townstand");
    await expect(page.locator("body")).not.toContainText(/GameDay OS|Nurve Sports Operations/);
    const width = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, viewport: document.documentElement.clientWidth }));
    expect(width.scroll).toBeLessThanOrEqual(width.viewport + 1);
  });
}
