import { defineConfig, devices } from "@playwright/test";
export default defineConfig({
  testDir: "./tests/mobile", timeout: 60_000,
  use: { baseURL: "http://127.0.0.1:3108", trace: "retain-on-failure" },
  projects: [
    { name: "phone-390", use: { ...devices["iPhone 13"], defaultBrowserType: "chromium" } },
    { name: "phone-360", use: { ...devices["Pixel 5"], viewport: { width: 360, height: 800 } } },
  ],
  webServer: { command: "npm run build && npm run start -- --hostname 127.0.0.1 --port 3108", url: "http://127.0.0.1:3108/login", reuseExistingServer: false, timeout: 180_000, env: { NEXT_PUBLIC_SUPABASE_URL: "", NEXT_PUBLIC_SUPABASE_ANON_KEY: "", SUPABASE_SERVICE_ROLE_KEY: "", NEXT_PUBLIC_APP_ENV: "production", VERCEL_ENV: "preview", NEXT_PUBLIC_ENABLE_DEV_LOGIN: "false" } },
});
