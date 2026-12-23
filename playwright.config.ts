import { defineConfig, devices } from "@playwright/test";
export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  reporter: "list",
  use: { baseURL: "http://127.0.0.1:3000", trace: "retain-on-failure" },
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
    ...(process.env.PLB_BROWSER_MATRIX==="1" ? [
      { name: "firefox", use: { ...devices["Desktop Firefox"] } },
      { name: "webkit", use: { ...devices["Desktop Safari"] } },
    ] : []),
  ],
  webServer: {
    command:process.env.PLB_PRODUCTION_LAB==="1"?"npm run start":"npm run dev",
    cwd:process.env.PLB_APP_DIR||undefined,
    stdout:process.env.PLB_PRODUCTION_LAB==="1"?"pipe":"ignore",
    url:"http://127.0.0.1:3000",
    reuseExistingServer:!process.env.CI&&process.env.PLB_PRODUCTION_LAB!=="1",
    timeout:120_000,
  }
});
