import { defineConfig } from "@playwright/test";
import { DESKTOP, shared } from "./playwright.config.js";

// The local performance check: `npm run e2e:perf`. Not part of `npm run e2e` or CI, since timings depend on the machine.
export default defineConfig({
  ...shared,
  // The ladder report has its own: playwright.ladder.config.ts
  testMatch: ["perf.spec.ts"],
  timeout: 120_000,
  projects: [
    { name: "desktop", use: { viewport: DESKTOP }, grepInvert: /software GL/ },
    // Playwright's headless shell, the browser the playground's IDE tests run in: WebGL on SwiftShader
    { name: "software-gl", use: { viewport: DESKTOP, channel: "chromium-headless-shell" }, grep: /software GL/ },
  ],
});
