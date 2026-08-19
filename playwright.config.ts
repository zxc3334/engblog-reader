// playwright.config.ts
import { defineConfig, devices } from "@playwright/test";
import dotenv from "dotenv";
dotenv.config();

export default defineConfig({
  testDir: "./e2e",
  workers: 1,
  // 偏瞬时故障（如后端启动竞态导致的单次 500）自动重跑一次
  retries: 1,
  reporter: [["list"], ["@midscene/web/playwright-reporter"]],
  use: {
    baseURL: "http://localhost:5173",
    // 本机 Chrome（cdn.playwright.dev 国内不可达，未下载 Chromium）
    channel: "chrome",
    headless: true,
  },
  projects: [
    {
      name: "desktop",
      use: { viewport: { width: 1280, height: 800 } },
    },
    {
      // 地铁通勤手机场景：触屏 + 移动 UA，继续用本机 Chrome
      name: "mobile",
      use: { ...devices["Pixel 5"] },
    },
  ],
  webServer: {
    command: "pnpm dev",
    url: "http://localhost:5173",
    reuseExistingServer: true,
    timeout: 60_000,
  },
});
