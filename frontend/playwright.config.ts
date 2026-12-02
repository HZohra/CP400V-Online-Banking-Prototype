import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "tests",
  workers: 1,
  outputDir: "node_modules/.test-results",
  use: {
    baseURL: "http://127.0.0.1:5184",
    channel: process.env.PLAYWRIGHT_CHANNEL || undefined,
  },
  webServer: [
    {
      command:
        "VITE_USE_MOCK_API=true npm run dev -- --host 127.0.0.1 --port 5184 --strictPort",
      url: "http://127.0.0.1:5184",
    },
    {
      command:
        "VITE_USE_MOCK_API=false npm run dev -- --host 127.0.0.1 --port 5185 --strictPort",
      url: "http://127.0.0.1:5185",
    },
  ],
});
